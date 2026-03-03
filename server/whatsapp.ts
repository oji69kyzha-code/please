import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    WASocket,
    makeCacheableSignalKeyStore,
    makeInMemoryStore
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import { Server as SocketServer } from 'socket.io';
import pino from 'pino';
import { WhatsAppStatus, BulkSendUpdate } from '../shared/api';

const logger = pino({ level: 'silent' });

export class WhatsAppManager {
    private static instance: WhatsAppManager | null = null;
    private sock: WASocket | null = null;
    private io: SocketServer | null = null;
    private qr: string | null = null;
    private isReady: boolean = false;
    private authFolder = 'auth_info_baileys';
    private store = makeInMemoryStore({});

    private constructor(io: SocketServer) {
        this.io = io;
        this.store.readFromFile('./baileys_store.json');
        setInterval(() => {
            this.store.writeToFile('./baileys_store.json');
        }, 10_000);

        this.init();

        this.io.on('connection', (socket) => {
            console.log('Socket client connected');
            socket.emit('whatsapp-status', this.getStatus());

            socket.on('get-chat-history', (phone: string) => {
                const jid = phone.includes('@') ? phone : `${phone.replace(/\D/g, '')}@s.whatsapp.net`;
                const messages = this.store.messages[jid]?.array || [];
                socket.emit('chat-history', { phone, messages });
            });
        });
    }

    public static getInstance(io?: SocketServer): WhatsAppManager {
        if (!WhatsAppManager.instance) {
            if (!io) throw new Error('WhatsAppManager needs a SocketServer instance for initialization');
            WhatsAppManager.instance = new WhatsAppManager(io);
        }
        return WhatsAppManager.instance;
    }

    async init() {
        const { state, saveCreds } = await useMultiFileAuthState(this.authFolder);

        this.sock = makeWASocket({
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger as any),
            },
            printQRInTerminal: true,
            logger: logger as any,
        });

        this.store.bind(this.sock.ev);
        this.sock.ev.on('creds.update', saveCreds);

        this.sock.ev.on('connection.update', (update) => {
            const { connection, lastDisconnect, qr } = update;

            if (qr) {
                this.qr = qr;
                this.io?.emit('whatsapp-qr', qr);
            }

            if (connection === 'close') {
                const shouldReconnect = (lastDisconnect?.error as Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
                console.log('WhatsApp connection closed, reconnecting:', shouldReconnect);
                this.isReady = false;
                this.qr = null;
                this.io?.emit('whatsapp-status', { isReady: false, qr: this.qr } as WhatsAppStatus);
                if (shouldReconnect) {
                    this.init();
                }
            } else if (connection === 'open') {
                console.log('WhatsApp opened connection');
                this.isReady = true;
                this.qr = null;
                this.io?.emit('whatsapp-status', { isReady: true, qr: null } as WhatsAppStatus);
            }
        });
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
