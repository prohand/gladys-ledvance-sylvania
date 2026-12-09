# LEDVANCE / SYLVANIA

Controle sus luces, tiras LED, enchufes e interruptores **LEDVANCE / SYLVANIA SMART+ WiFi** desde Gladys: encendido/apagado, brillo, temperatura de blanco, color y medición de consumo de los enchufes.

La gama SMART+ WiFi funciona con la nube de Tuya: la integración se conecta a través de la API oficial Tuya Cloud, con las credenciales de un proyecto en la nube gratuito vinculado a la cuenta de su app. Se necesita conexión a Internet.

> **Modelos Matter**: las luces Matter recientes de LEDVANCE funcionan en local, sin nube. Añádalas mejor con la integración **Matter** incluida en Gladys.
>
> **Los modelos SMART+ Bluetooth y Zigbee** no son compatibles con esta integración (use la integración Zigbee2mqtt para los modelos Zigbee).

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **LEDVANCE / SYLVANIA** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

### 1. Crear un proyecto en la nube

1. Cree una cuenta gratuita en la [plataforma Tuya IoT](https://platform.tuya.com/) (cualquier dirección de correo).
2. **Cloud** → **Development** → **Create Cloud Project**: elija el método de desarrollo **Smart Home** y el **centro de datos** de su región (Central Europe para la mayoría de los usuarios europeos). Mantenga los servicios de API propuestos (IoT Core, Authorization).
3. En la pestaña **Overview** del proyecto, anote el **Access ID/Client ID** y el **Access Secret/Client Secret**.

### 2. Vincular la cuenta de su app

En la pestaña **Devices** del proyecto: **Link App Account** → **Add App Account**, y escanee el código QR con la app que contiene sus luces (pestaña **Yo**, icono de escaneo arriba). Los dispositivos aparecen en el proyecto.

Si la app LEDVANCE o SYLVANIA no ofrece escanear el código, instale la app **Smart Life**, añada en ella sus dispositivos SMART+ WiFi (son compatibles) y vincule esa cuenta.

### 3. Completar la integración

En la pestaña **Configuración** de la integración en Gladys:

- **Access ID** y **Access Secret**: los valores del proyecto;
- **Centro de datos**: el del proyecto;
- **Intervalo de actualización**: frecuencia de lectura de los estados (120 s por defecto). Cada lectura es una llamada a la nube: el plan gratuito del proyecto tiene una cuota mensual, sea razonable.

Guarde y haga clic en **Probar la conexión**: la integración indica cuántas luces y enchufes ha encontrado. El estado en la parte superior de la página explica cualquier problema (credenciales rechazadas, servicio IoT Core caducado...). El servicio gratuito IoT Core debe renovarse en la plataforma cada pocos meses.

## Uso

Abra **Descubrimiento** en la integración para añadir los dispositivos a Gladys. Cada uno recibe las funciones que realmente tiene:

| Dispositivo                   | Funciones                                                                            |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| Bombilla, tira, foco...       | Encendido/apagado, brillo, temperatura de color, color (RGB)                         |
| Enchufe, regleta, interruptor | Encendido/apagado por salida, potencia (W), tensión (V) y corriente (mA) si se miden |

Los estados se leen en el intervalo elegido y justo después de cada orden enviada desde Gladys. Un dispositivo desenchufado o sin Wi-Fi muestra una insignia roja «inaccesible».

## Escenas y paneles

**Disparadores**

- **Dispositivo LEDVANCE en línea o sin conexión**: una luz o un enchufe perdió su conexión con la nube, o la recuperó (corte de luz, Wi-Fi caído). Filtre por dispositivo y por nuevo estado; la escena recibe `device_name` y `status`.
- **Nuevo dispositivo LEDVANCE encontrado**: se añadió un dispositivo a la cuenta de la app vinculada. Filtre por tipo (luz, enchufe); la escena recibe `device_name`, `device_type` y `online`.

**Acciones**

- **Actualizar dispositivos LEDVANCE**: lee ahora todos los estados. Salidas: dispositivos en línea, dispositivos sin conexión, luces encendidas.
- **Apagar todas las luces LEDVANCE**: solo las luces, o luces y enchufes. Salida: el número de dispositivos apagados.
- **Hacer parpadear una luz LEDVANCE**: hace parpadear una luz de 1 a 5 veces como alerta visual y luego restaura su estado. Salida: el número de parpadeos.

**Widget de panel**

El widget **Luces LEDVANCE** muestra cuántas luces están encendidas, cuántos dispositivos están en línea, el estado de cada dispositivo (encendido con su brillo o potencia, apagado, sin conexión) y dos botones: **Apagar todo** y **Actualizar**.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra un issue en el [repositorio de GitHub](https://github.com/prohand/gladys-ledvance-sylvania/issues).
