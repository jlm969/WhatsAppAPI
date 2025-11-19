# WhatsAppAPI



Para ejecutar e iniciar sesion por primera vez en whatsapp. 



cd /home/"usuario"/api-server

&nbsp; 

&nbsp;	

1\. Eliminar las instalaciones anteriores (si existen)

&nbsp;	rm -rf node\_modules package-lock.json



2\.	Copiar los archivos de tu proyecto (api\_server.js, package.json) 

&nbsp;

3\. Ejecutar: 

&nbsp;   npm install



4\. Ejecutar la Api  

&nbsp; 	node api\_server.js



5\. Busca en la consola de tu servidor la URL de datos del QR

&nbsp;  (empieza con data:image/png;base64,...) y pegala en una pestaña del 

&nbsp;  navegador para ver la imagen y escanearla.

&nbsp;  Una Vez logueado deberia aparecer algo como esto...

&nbsp;  

&nbsp;  0|whatsapp | \[WHATSAPP] Inicializando cliente de WhatsApp...

&nbsp;  0|whatsapp | \[WHATSAPP] Autenticado! Sesion guardada.

&nbsp;  0|whatsapp | \[WHATSAPP] Cliente listo y conectado!



6\. Enviar un mensaje: (Desde Otra Terminal)

&nbsp;	curl -X POST -H "Content-Type: application/json" -d '{"to": "3464442752", "message": "Hola desde mi API de WhatsApp!"}'http://localhost:3000/send-message

