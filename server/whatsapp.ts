import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    WASocket,
    makeCacheableSignalKeyStore
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { Server as SocketServer } from 'socket.io';
import pino from 'pino';
import { WhatsAppStatus, BulkSendUpdate } from '../shared/api';

const logger = pino({ level: 'debug' });

export class WhatsAppManager {
    private static instance: WhatsAppManager | null = null;
    private sock: WASocket | null = null;
    private io: SocketServer | null = null;
    private qr: string | null = null;
    private isReady: boolean = false;
    private authFolder = 'auth_info_baileys';
    private isInitializing: boolean = false;

    private constructor(io: SocketServer) {
        this.io = io;
        console.log('WhatsAppManager instance created');
        this.init();

        this.setupSocketHandlers();
    }

    private setupSocketHandlers() {
        this.io?.on('connection', (socket) => {
            console.log('Socket client connected, ID:', socket.id);
            socket.emit('whatsapp-status', this.getStatus());
        });
    }

    public static getInstance(io?: SocketServer): WhatsAppManager {
        const globalInstance = global as any;
        if (!globalInstance.whatsappManager) {
            if (!io) throw new Error('WhatsAppManager needs a SocketServer instance for initialization');
            globalInstance.whatsappManager = new WhatsAppManager(io);
        } else if (io) {
            // Refresh io if needed
            globalInstance.whatsappManager.io = io;
            globalInstance.whatsappManager.setupSocketHandlers();
        }
        return globalInstance.whatsappManager;
    }

    async init() {
        if (this.isInitializing) return;
        this.isInitializing = true;

        try {
            if (this.sock) {
                console.log('--- CLOSING PREVIOUS WHATSAPP SOCKET ---');
                try {
                    this.sock.ev.removeAllListeners('connection.update');
                    this.sock.ev.removeAllListeners('creds.update');
                    this.sock.end(undefined);
                } catch (e) {
                    console.error('Error closing old socket:', e);
                }
            }

            console.log('--- Initializing WhatsApp Socket ---');
            const { state, saveCreds } = await useMultiFileAuthState(this.authFolder);

            this.sock = makeWASocket({
                auth: {
                    creds: state.creds,
                    keys: makeCacheableSignalKeyStore(state.keys, logger as any),
                },
                printQRInTerminal: false,
                logger: logger as any,
                browser: ['Linux', 'Chrome', '121.0.6167.184'],
                connectTimeoutMs: 60000,
                defaultQueryTimeoutMs: 60000,
                generateHighQualityLinkPreview: false,
                retryRequestDelayMs: 5000,
            });

            this.sock.ev.on('creds.update', saveCreds);

            this.sock.ev.on('connection.update', (update) => {
                const { connection, lastDisconnect, qr } = update;

                if (qr) {
                    console.log('--- NEW QR CODE GENERATED ---');
                    this.qr = qr;
                    this.io?.emit('whatsapp-qr', qr);
                    this.io?.emit('whatsapp-status', this.getStatus());
                }

                if (connection === 'close') {
                    const error = (lastDisconnect?.error as Boom);
                    const statusCode = error?.output?.statusCode;
                    const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

                    console.log(`WhatsApp CLOSED. Msg: ${error?.message}, Status: ${statusCode}, Reconnecting: ${shouldReconnect}`);

                    this.isReady = false;
                    this.qr = null;
                    this.isInitializing = false;
                    this.io?.emit('whatsapp-status', this.getStatus());

                    if (shouldReconnect) {
                        const delay = statusCode === 405 ? 30000 : 10000;
                        console.log(`Scheduling reconnect in ${delay/1000}s...`);
                        setTimeout(() => this.init(), delay);
                    }
                } else if (connection === 'open') {
                    console.log('WhatsApp connection OPENED successfully');
                    this.isReady = true;
                    this.qr = null;
                    this.isInitializing = false;
                    this.io?.emit('whatsapp-status', this.getStatus());
                }
            });
        } catch (error) {
            console.error('Failed to initialize WhatsApp socket:', error);
            this.isInitializing = false;
            setTimeout(() => this.init(), 10000);
        }
    }

    async sendMessage(phoneNumber: string, text: string, media?: { buffer: Buffer, mimetype: string }) {
        if (!this.sock || !this.isReady) throw new Error('WhatsApp not ready');
        
        let id = phoneNumber.replace(/\D/g, '');
        if (!id.endsWith('@s.whatsapp.net')) {
            id += '@s.whatsapp.net';
        }
        
        if (media) {
            const isImage = media.mimetype.startsWith('image/');
            const isVideo = media.mimetype.startsWith('video/');
            
            if (isImage) {
                return await this.sock.sendMessage(id, { image: media.buffer, caption: text });
            } else if (isVideo) {
                return await this.sock.sendMessage(id, { video: media.buffer, caption: text });
            }
        }
        
        return await this.sock.sendMessage(id, { text });
    }

    async bulkSend(leads: { phone: string }[], message: string, media?: { buffer: Buffer, mimetype: string }) {
        for (const lead of leads) {
            try {
                // Random delay 3-5 seconds
                const delay = Math.floor(Math.random() * 2000) + 3000;
                await new Promise(resolve => setTimeout(resolve, delay));
                
                await this.sendMessage(lead.phone, message, media);
                this.io?.emit('bulk-send-status', { phone: lead.phone, status: 'sent' } as BulkSendUpdate);
            } catch (error) {
                console.error(`Failed to send to ${lead.phone}:`, error);
                this.io?.emit('bulk-send-status', { phone: lead.phone, status: 'failed', error: String(error) } as BulkSendUpdate);
            }
        }
    }

    getStatus(): WhatsAppStatus {
        return {
            isReady: this.isReady,
            qr: this.qr
        };
    }

    getSocket() {
        return this.sock;
    }
}
