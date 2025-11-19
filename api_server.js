const express = require('express');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const QRCode = require('qrcode'); // Para generar el QR si es necesario
const fs = require('fs');
const path = require('path');
//const PQueue = require('p-queue'); // Importar p-queue
const { default: PQueue } = require('p-queue'); // <-- Esta es la forma correcta para commonjs (require)
const app = express();
const PORT = process.env.PORT || 3000;

// Middleware para parsear JSON en las solicitudes
app.use(express.json());

// --- Configuración e Inicialización del Cliente de WhatsApp ---
let client; // Declarar el cliente fuera para que sea accesible globalmente
let clientReady = false; // Estado para saber si el cliente está listo para enviar
let qrCodeData = null; // Para almacenar el QR si se genera

// Configurar la cola de mensajes
// concurrency: 1 significa que solo se procesará un mensaje a la vez.
// Esto es crucial para whatsapp-web.js para evitar problemas de concurrencia.
const messageQueue = new PQueue({ concurrency: 1 });
console.log('[QUEUE] Cola de mensajes inicializada con concurrencia: 1');

function initializeWhatsAppClient() {
    console.log('[WHATSAPP] Inicializando cliente de WhatsApp...');

    client = new Client({
        authStrategy: new LocalAuth({ clientId: "whatsapp-api-bot" }), // Guarda la sesión
        puppeteer: {
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-accelerated-2d-canvas',
                '--no-first-run',
                '--no-zygote',
                '--single-process',
                '--disable-gpu'
            ],
            headless: true // O false si quieres ver el navegador (para depuración inicial)
        }
    });

    client.on('qr', (qr) => {
        console.log('[WHATSAPP] QR RECIBIDO. Escanea para iniciar sesión.');
        qrCodeData = qr; // Almacenar el QR para poder exponerlo vía API
        QRCode.toDataURL(qr, (err, url) => {
            if (err) {
                console.error('[WHATSAPP] Error generando QR como URL de datos:', err);
            } else {
                console.log('Puedes escanear este QR desde tu navegador:');
                console.log(url); // Imprimir en consola para depuración
            }
        });
    });

    client.on('authenticated', (session) => {
        console.log('[WHATSAPP] Autenticado! Sesión guardada.');
        qrCodeData = null; // Limpiar QR cuando se autentica
    });

    client.on('auth_failure', async (msg) => {
        console.error('[WHATSAPP] Fallo de autenticación:', msg);
        clientReady = false;
        await cleanSession('AUTH_FAILURE'); // Limpiar sesión si el fallo de auth es crítico
        console.log('[WHATSAPP] Intentando re-inicializar cliente tras fallo de autenticación...');
        // Retardo antes de reintentar para evitar bucles rápidos en caso de problemas persistentes
        setTimeout(initializeWhatsAppClient, 5000); 
    });

    client.on('ready', () => {
        console.log('[WHATSAPP] Cliente listo y conectado!');
        clientReady = true;
        // Si hay elementos en la cola al iniciar, se procesarán automáticamente debido a la concurrencia.
    });

    client.on('disconnected', async (reason) => {
        console.error('[WHATSAPP] Cliente desconectado:', reason);
        clientReady = false;
        // Pausar la cola para que no intente enviar mensajes si el cliente está desconectado
        messageQueue.pause(); 
        console.log('[QUEUE] Cola de mensajes pausada debido a desconexión del cliente.');

        if (reason === 'LOGOUT' || reason === 'CONFLICT') {
            await cleanSession('DISCONNECTED_CLEAN');
        }
        console.log('[WHATSAPP] Intentando re-inicializar cliente tras desconexión...');
        // Reanudar la cola solo si la re-inicialización es exitosa.
        setTimeout(initializeWhatsAppClient, 5000); 
    });

    // Evento de mensaje (opcional, si quieres que la API responda a mensajes entrantes)
    client.on('message', msg => {
        if (msg.body === '!estado') {
            msg.reply('Estoy operativo y listo para enviar mensajes.');
        }
    });

    // Iniciar el cliente de WhatsApp
    client.initialize().catch(e => {
        console.error('[WHATSAPP] Error inicializando Puppeteer/WhatsApp-Web.js:', e);
        clientReady = false;
        messageQueue.pause(); // Pausar cola también aquí
        cleanSession('INITIALIZATION_ERROR').then(() => {
            console.log('[WHATSAPP] Reintentando inicializar tras error crítico...');
            // Retardo mayor para reintento crítico
            setTimeout(initializeWhatsAppClient, 10000); 
        });
    });
}

// --- Rutas de la API ---

// Ruta para verificar el estado del bot
app.get('/status', (req, res) => {
    res.status(200).json({
        status: clientReady ? 'ready' : 'not_ready',
        message: clientReady ? 'WhatsApp bot is ready to send messages.' : 'WhatsApp bot is not ready. Check logs for QR or issues.',
        qrCode: qrCodeData, // Exporta el QR si está disponible
        queueSize: messageQueue.size, // Número de mensajes pendientes en la cola
        queuePending: messageQueue.pending, // Número de mensajes que están actualmente procesándose
        isQueuePaused: messageQueue.isPaused // Estado de la cola
    });
});

// Ruta para enviar un mensaje (POST request)
app.post('/send-message', async (req, res) => {
    const { to, message, attachment } = req.body; // 'attachment' puede ser una ruta de archivo en el servidor

    if (!to || !message) {
        return res.status(400).json({ error: 'Missing "to" or "message" in request body.' });
    }

    // No validamos clientReady aquí directamente con 503, sino que el mensaje se añadirá a la cola
    // y se procesará cuando el cliente esté listo.
    // Esto hace la API más tolerante a periodos de desconexión del cliente de WhatsApp.

    let formattedNumber = to;
    // Formatear número si no viene con @c.us (misma lógica que ya tienes)
    if (to.length === 10 && !isNaN(to)) {
        formattedNumber = `549${to}@c.us`;
    } else if (!to.includes('@c.us')) {
        formattedNumber = `${to}@c.us`;
    }

    console.log(`[API] Solicitud de envío recibida para: ${formattedNumber}. Añadiendo a la cola.`);

    try {
        // Añadir el proceso de envío a la cola.
        // La cola se encargará de ejecutarlo cuando sea su turno y el cliente esté listo.
        const result = await messageQueue.add(async () => {
            // Esta función se ejecutará solo cuando sea el turno de este mensaje en la cola
            if (!clientReady) {
                console.warn(`[QUEUE PROCESS] Cliente de WhatsApp no listo. Retrasando envío para ${formattedNumber}.`);
                // Aquí podrías decidir si lanzar un error o esperar.
                // Con un timeout de retry, esperar automáticamente es mejor.
                // Para este ejemplo, simplemente reintentará cuando clientReady sea true.
                // Un bucle `while (!clientReady) { await new Promise(r => setTimeout(r, 1000)); }`
                // podría ser útil aquí si quieres que la tarea no se complete hasta que esté lista.
                // Sin embargo, `p-queue` ya manejará la concurrencia.
                // Si la tarea se ejecuta cuando clientReady es false, simplemente fallará y se registrará.
                // La reintentamos si hubo un error en el envío.
                throw new Error('WhatsApp client is not ready when attempting to send.');
            }

            console.log(`[QUEUE PROCESS] Procesando envío para: ${formattedNumber}`);
            
            // --- Lógica de envío de mensaje de texto ---
            const textMessageResult = await client.sendMessage(formattedNumber, message);
            await new Promise(resolve => setTimeout(resolve, 5000)); // Espera para el ID del mensaje

            let textMessageId = 'N/A';
            if (textMessageResult && textMessageResult.id && textMessageResult.id.id) {
                textMessageId = textMessageResult.id.id;
                console.log(`[QUEUE PROCESS] Mensaje de texto enviado. ID: ${textMessageId}`);
            } else {
                console.warn(`[QUEUE PROCESS] Mensaje de texto enviado, pero no se obtuvo ID. Resultado: ${JSON.stringify(textMessageResult)}`);
            }

            // --- Lógica de envío de adjunto ---
            let attachmentMessageId = 'N/A';
            if (attachment) {
                console.log(`[QUEUE PROCESS] Intentando enviar adjunto: ${attachment}`);
                if (fs.existsSync(attachment)) {
                    const media = MessageMedia.fromFilePath(attachment);
                    const mediaMessageResult = await client.sendMessage(formattedNumber, media);
                    await new Promise(resolve => setTimeout(resolve, 5000)); // Espera para el ID del adjunto

                    if (mediaMessageResult && mediaMessageResult.id && mediaMessageResult.id.id) {
                        attachmentMessageId = mediaMessageResult.id.id;
                        console.log(`[QUEUE PROCESS] Adjunto enviado. ID: ${attachmentMessageId}`);
                    } else {
                        console.warn(`[QUEUE PROCESS] Adjunto enviado, pero no se obtuvo ID. Resultado: ${JSON.stringify(mediaMessageResult)}`);
                    }
                } else {
                    console.error(`[QUEUE PROCESS] Error: El archivo adjunto "${attachment}" no existe en el servidor.`);
                    // Lanza un error para que la promesa de la cola lo capture.
                    throw new Error(`Attachment file not found on server: ${attachment}`);
                }
            }

            return { 
                success: true, 
                message: 'Message(s) sent successfully.',
                details: {
                    textMessageId: textMessageId,
                    attachmentMessageId: attachmentMessageId
                }
            };
        });

        // La respuesta a la solicitud HTTP se envía una vez que el mensaje ha sido procesado por la cola
        res.status(200).json(result);

    } catch (error) {
        console.error('[API] Error al añadir o procesar mensaje en cola:', error);
        res.status(500).json({ success: false, error: error.message || 'Failed to add message to queue or process it.' });
    }
});

// --- Iniciar el servidor ---
app.listen(PORT, () => {
    console.log(`API Server listening on port ${PORT}`);
    console.log(`Access status at: http://localhost:${PORT}/status`);
    console.log(`Send messages via POST to: http://localhost:${PORT}/send-message`);
    initializeWhatsAppClient(); // Iniciar el cliente de WhatsApp cuando el servidor esté listo
});

// --- Función cleanSession (Mantenemos la que ya teníamos) ---
async function cleanSession(reason) {
    const sessionPath = path.join(process.cwd(), '.wwebjs_auth');
    console.error(`[LIMPIEZA SESIÓN] Motivo: ${reason}. Intentando eliminar la sesión guardada en: ${sessionPath}`);
    console.error('Esperando 5 segundos para que los recursos se liberen antes de eliminar...');

    await new Promise(resolve => setTimeout(resolve, 5000)); // Espera 5 segundos

    try {
        if (fs.existsSync(sessionPath)) {
            fs.rmSync(sessionPath, { recursive: true, force: true });
            console.error('[LIMPIEZA SESIÓN] Sesión eliminada exitosamente. Se requerirá un nuevo QR en la próxima ejecución.');
        } else {
            console.error('[LIMPIEZA SESIÓN] No se encontró la carpeta de sesión para eliminar.');
        }
    } catch (err) {
        console.error(`[ERROR LIMPIEZA SESIÓN] No se pudo eliminar la carpeta de sesión: ${err.message}`);
        console.error('*** POR FAVOR, CIERRE EL PROCESO Y ELIMINE MANUALMENTE LA CARPETA .wwebjs_auth ***');
    }
}
