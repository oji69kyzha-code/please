import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription,
  DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { QRCodeSVG } from 'qrcode.react';
import { Paperclip, Send, Loader2, CheckCircle2, XCircle, MessageSquare } from 'lucide-react';
import { WhatsAppStatus, BulkSendUpdate } from '@shared/api';
import { toast } from "sonner";
import { ScrollArea } from "@/components/ui/scroll-area";

interface Lead {
  id: number;
  name: string;
  phone: string;
  phoneUnlocked: boolean;
}

interface WhatsAppModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedLeads: Lead[];
}

export function WhatsAppModal({ open, onOpenChange, selectedLeads }: WhatsAppModalProps) {
    const [status, setStatus] = useState<WhatsAppStatus>({ isReady: false, qr: null });
    const [message, setMessage] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [isSending, setIsSending] = useState(false);
    const [updates, setUpdates] = useState<Record<string, BulkSendUpdate>>({});
    const [history, setHistory] = useState<any[]>([]);
    const [selectedChat, setSelectedChat] = useState<string | null>(null);
    const socketRef = useRef<Socket | null>(null);

    const unlockedSelectedLeads = selectedLeads.filter(l => l.phoneUnlocked);

    useEffect(() => {
        if (open && !socketRef.current) {
            socketRef.current = io();
            
            socketRef.current.on('whatsapp-status', (newStatus: WhatsAppStatus) => {
                setStatus(newStatus);
            });

            socketRef.current.on('whatsapp-qr', (qr: string) => {
                setStatus({ isReady: false, qr });
            });

            socketRef.current.on('bulk-send-status', (update: BulkSendUpdate) => {
                setUpdates(prev => ({ ...prev, [update.phone]: update }));
                if (Object.keys(updates).length + 1 >= unlockedSelectedLeads.length) {
                    setIsSending(false);
                }
            });

            socketRef.current.on('chat-history', ({ phone, messages }) => {
                setHistory(messages);
            });

            if (unlockedSelectedLeads.length === 1) {
                setSelectedChat(unlockedSelectedLeads[0].phone);
                socketRef.current.emit('get-chat-history', unlockedSelectedLeads[0].phone);
            }
        }

        return () => {
            if (!open && socketRef.current) {
                socketRef.current.disconnect();
                socketRef.current = null;
            }
        };
    }, [open]);

    const handleSend = async () => {
        if (!message && !file) {
            toast.error("Please enter a message or attach an image");
            return;
        }

        setIsSending(true);
        setUpdates({});

        const formData = new FormData();
        formData.append('text', message);
        formData.append('leads', JSON.stringify(unlockedSelectedLeads.map(l => ({ phone: l.phone, name: l.name }))));
        if (file) {
            formData.append('media', file);
        }

        try {
            const response = await fetch('/api/whatsapp/bulk-send', {
                method: 'POST',
                body: formData,
            });
            const data = await response.json();
            if (data.success) {
                toast.success("Bulk sending started");
            } else {
                toast.error(data.error || "Failed to start bulk sending");
                setIsSending(false);
            }
        } catch (error) {
            toast.error("Failed to send request");
            setIsSending(false);
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[550px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <MessageSquare className="h-5 w-5 text-[#25D366]" />
                        WhatsApp Marketing
                    </DialogTitle>
                    <DialogDescription>
                        {status.isReady 
                            ? `Recipient List: ${unlockedSelectedLeads.length} Unlocked Leads selected.`
                            : "Connect your WhatsApp to start marketing automation."
                        }
                    </DialogDescription>
                </DialogHeader>

                {!status.isReady ? (
                    <div className="flex flex-col items-center justify-center p-6 space-y-4">
                        {status.qr ? (
                            <>
                                <div className="p-4 bg-white rounded-lg border">
                                    <QRCodeSVG value={status.qr} size={256} />
                                </div>
                                <p className="text-sm text-center text-slate-600">
                                    Scan this QR code with your WhatsApp app (Linked Devices)
                                </p>
                            </>
                        ) : (
                            <div className="flex flex-col items-center space-y-2">
                                <Loader2 className="h-8 w-8 animate-spin text-green-500" />
                                <p className="text-sm text-slate-600">Initializing WhatsApp connection...</p>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4 py-4">
                        {unlockedSelectedLeads.length === 1 && history.length > 0 && (
                           <div className="space-y-2">
                                <label className="text-xs font-medium text-slate-500 uppercase">Chat History</label>
                                <ScrollArea className="h-[120px] border rounded-md p-2 bg-slate-50 dark:bg-slate-900">
                                    <div className="space-y-2">
                                        {history.map((msg, i) => (
                                            <div key={i} className={`flex flex-col ${msg.key.fromMe ? 'items-end' : 'items-start'}`}>
                                                <div className={`px-2 py-1 rounded text-xs max-w-[80%] ${msg.key.fromMe ? 'bg-green-100 dark:bg-green-900' : 'bg-slate-200 dark:bg-slate-800'}`}>
                                                    {msg.message?.conversation || msg.message?.extendedTextMessage?.text || "[Media]"}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </ScrollArea>
                           </div>
                        )}

                        <div className="space-y-2">
                            <label className="text-sm font-medium">Message</label>
                            <Textarea 
                                placeholder="Type your message here..." 
                                className="min-h-[120px]"
                                value={message}
                                onChange={(e) => setMessage(e.target.value)}
                                disabled={isSending}
                            />
                        </div>

                        <div className="flex items-center gap-2">
                            <Input 
                                type="file" 
                                id="media-upload" 
                                className="hidden" 
                                accept="image/*"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                disabled={isSending}
                            />
                            <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={() => document.getElementById('media-upload')?.click()}
                                disabled={isSending}
                                className="h-9"
                            >
                                <Paperclip className="h-4 w-4 mr-2" />
                                {file ? file.name : 'Attach Image'}
                            </Button>
                            {file && (
                                <Button variant="ghost" size="sm" onClick={() => setFile(null)}>Remove</Button>
                            )}
                        </div>

                        {isSending && (
                            <div className="max-h-[120px] overflow-y-auto border rounded-md p-2 text-xs space-y-1 bg-slate-50 dark:bg-slate-900">
                                {Object.values(updates).map((update, i) => (
                                    <div key={i} className="flex items-center justify-between">
                                        <span className="truncate flex-1">{update.phone}</span>
                                        {update.status === 'sent' 
                                            ? <CheckCircle2 className="h-3 w-3 text-green-500 ml-2" />
                                            : <XCircle className="h-3 w-3 text-red-500 ml-2" title={update.error} />
                                        }
                                    </div>
                                ))}
                                {Object.keys(updates).length < unlockedSelectedLeads.length && (
                                    <div className="flex items-center gap-2 text-slate-500 italic">
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        Sending in progress...
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
                    {status.isReady && (
                        <Button 
                            className="bg-[#25D366] hover:bg-[#128C7E] text-white" 
                            onClick={handleSend}
                            disabled={isSending || unlockedSelectedLeads.length === 0}
                        >
                            <Send className="h-4 w-4 mr-2" />
                            {isSending ? 'Sending...' : 'Send Bulk Message'}
                        </Button>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
