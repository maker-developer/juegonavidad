# Sabichoso para iPhone

App nativa en Swift y SwiftUI (iOS 17 o posterior), sin librerías de terceros. Las reglas, las preguntas y el tiempo los lleva el servidor de `../server`, el mismo de la versión web: en una sala pueden jugar a la vez iPhones y navegadores.

## Instalarla en un iPhone con una cuenta gratis de Apple

Hace falta una Mac con Xcode 16 o posterior.

1. Abre `Sabichoso.xcodeproj`.
2. En *Signing & Capabilities*, elige tu equipo (tu Apple ID) y cambia el *Bundle Identifier* por uno tuyo.
3. Conecta el iPhone, elígelo arriba y pulsa ▶.

Con la cuenta gratis la app deja de abrir a los 7 días: se vuelve a instalar igual y no se pierde nada.

## Archivos

| Archivo | Qué hace |
|---|---|
| `Modelo.swift` | Lo que manda el servidor |
| `Enchufe.swift` | Conexión en tiempo real (protocolo de Socket.IO sobre el WebSocket del sistema) |
| `Juego.swift` | La sala, la reconexión, el perfil y las fotos |
| `InicioView`, `SalaView`, `PartidaView`, `FaseView`, `PodioView` | Las pantallas |
| `Tablero.swift`, `Piezas.swift`, `Efectos.swift`, `Estilo.swift` | Losas, ruleta, dados, animaciones y colores |
| `Autopiloto.swift` | Solo en las pruebas: juega sola una partida completa |

El servidor se cambia en `Juego.servidor`.

## Pruebas

Cada cambio en `ios/` compila la app en GitHub Actions y juega dos partidas completas en iPhones simulados: una con robots y otra con ocho jugadores simulados. Las capturas quedan en el borrador de release `pruebas-ios`.
