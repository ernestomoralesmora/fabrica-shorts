# Fábrica de Shorts

Le das un tema (o pulsas **Generar idea**) y la fábrica hace sola un YouTube Short vertical de unos 55 segundos:

1. **Investigación**: Claude busca en internet y contrasta cada dato con varias fuentes.
2. **Guion**: escribe un guion con gancho, giro y cierre, con rótulos y subtítulos.
3. **Voz**: Cartesia locuta cada escena (o Piper, una voz local gratuita, si no hay Cartesia).
4. **Audio**: se añaden música de suspense y efectos procedurales, sin derechos de autor.
5. **Escenas 3D**: Claude programa la animación con Three.js usando un kit de piezas (personas, edificios, dinero, rejas, coches…).
6. **Revisión**: se renderizan fotogramas de muestra, Claude los mira y corrige lo que esté mal.
7. **Render**: se genera un MP4 de 1080x1920 con subtítulos animados, listo para subir. También se guardan el título, la descripción y las fuentes.

Desde el panel puedes poner varios vídeos en cola, que se hacen solos aunque apagues tu ordenador. También puedes revisar el guion y la voz antes de animar y pedir cambios sobre un vídeo terminado.

## Qué necesitas

| Servicio | Para qué | Coste orientativo |
|---|---|---|
| VPS con Ubuntu 24.04 (p. ej. Hostinger KVM2: 2 CPU, 8 GB) | Donde vive la fábrica 24/7 | 7-10 €/mes |
| Plan de Claude Pro o Max (o una API key de Anthropic) | El "cerebro": investigación, guion, escenas y revisión | Tu plan actual |
| Cartesia (opcional pero recomendado) | Voz natural | Desde 5 $/mes |

Tu plan de Claude es lo que limita cuántos vídeos salen por semana. Pon en Ajustes cuántos permite tu plan para ver el contador.

## Instalación en el VPS

1. Contrata el VPS con **Ubuntu 24.04**.
2. Entra en la consola del VPS (por SSH o con la "Consola web" del panel de tu proveedor) como root.
3. Pega este comando:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/ernestomoralesmora/fabrica-shorts/main/bootstrap.sh | bash
   ```
   Descarga el código en `/root/fabrica-shorts` y ejecuta `install.sh`. Para actualizar la fábrica más adelante, vuelve a pegar el mismo comando.
4. Al terminar te dará un enlace como `https://12-34-56-78.sslip.io`. Esa es tu fábrica: ábrela y crea una contraseña.
5. **Conecta Claude**: en la consola del VPS ejecuta `sudo -u fabrica claude setup-token`, inicia sesión con tu cuenta de Claude y pega el token en **Ajustes**. Pulsa **Probar conexión**.
6. **Conecta Cartesia**: crea una API key en play.cartesia.ai, pégala en **Ajustes**, guarda, pulsa **Buscar** y elige una voz en español.

¿Tienes un dominio propio? Apúntalo a la IP del VPS e instala con `curl -fsSL https://raw.githubusercontent.com/ernestomoralesmora/fabrica-shorts/main/bootstrap.sh | DOMINIO=fabrica.tudominio.com bash`.

## Uso

- Escribe un tema o pega un enlace de referencia y pulsa **Generar vídeo**. Si escribes una línea por tema, crea varios vídeos de golpe.
- **Revisar guion y voz antes de animar**: el vídeo se detiene hasta que lo apruebes.
- En cada vídeo terminado puedes descargar el MP4 y la descripción (con fuentes), o escribir cambios y pulsar **Rehacer con estos cambios**.
- En **Ajustes** cambias el nombre del canal, la temática, el acento, el color, cuántos vídeos se hacen a la vez y cuántas rondas de revisión hace Claude.

Tiempos en un VPS de 2 CPU: unos 5-10 minutos de Claude y unos 15-25 minutos de render por vídeo, a 30 fps. A 24 fps el render va más rápido.

## Personalizar

- `pipeline/prompts.js`: las instrucciones que recibe Claude (estilo del guion, estructura, reglas de las escenas).
- `render/kit.js`: las piezas 3D disponibles. Si añades piezas, Claude las usará.
- `ejemplos/codice/scene.js`: el ejemplo que Claude imita. Si cambias de estilo visual, cambia este ejemplo.
- `render/shell.html`: los subtítulos, rótulos, sellos y la barra de progreso.
- `pipeline/mix.py`: la música y los efectos.

## Importante: monetización

YouTube no monetiza el "contenido no auténtico": vídeos producidos en masa, repetitivos o hechos con plantilla y con poca variación. Usa la fábrica como herramienta de producción, no como granja de contenido. Elige buenas historias, revisa los datos, varía el estilo y aporta valor real. Revisa cada vídeo antes de publicarlo.

## Mantenimiento

- Registros: `journalctl -u fabrica -f`
- Reiniciar: `systemctl restart fabrica`
- Actualizar: vuelve a pegar el comando de instalación. Tus vídeos y ajustes de `/opt/fabrica/data` no se tocan.
- Probar sin gastar Claude: `FABRICA_MOCK=1 node server.js` (usa el ejemplo del Códice Calixtino).
