# Argon - Combat HUD (Wrath & Glory)

Adaptación del [Argon - Combat HUD](https://foundryvtt.com/packages/enhancedcombathud) para el sistema **Warhammer 40,000: Wrath & Glory** de Foundry VTT, al estilo de las integraciones existentes para D&D 5e, PF2e, Dragonbane o Imperium Maledictum.

## Requisitos

- Foundry VTT v13 o v14 (probado contra Argon core 3.1 y 6.0, en sus modos clásico y compacto, y el sistema W&G para v14).
- Módulo **Argon - Combat HUD (CORE)** (`enhancedcombathud`).
- Sistema **Warhammer 40,000: Wrath & Glory** (`wrath-and-glory`).

## Instalación

1. Descomprime el zip en `Data/modules/` de tu instalación de Foundry, de modo que quede `Data/modules/enhancedcombathud-wrath-and-glory/module.json`.
2. Reinicia Foundry (o vuelve a la pantalla de configuración) y activa el módulo en tu mundo junto con Argon CORE.
3. Selecciona un token de Agente o Amenaza y abre el HUD con el botón de Argon en los controles de token (o Mayús + A).

## Qué incluye

**Retrato**
- En el modo compacto de Argon, Defensa, Resiliencia y los recursos aparecen como una fila de etiquetas pequeñas bajo las barras de Heridas y Shock.
- Heridas y Shock (cuentan hacia arriba, con color según lo cerca que estés del máximo). El Shock se oculta en amenazas sin Shock.
- Columna derecha con Defensa y Resiliencia (\* si hay armadura invulnerable), y los recursos: Ira y Fe (agentes), Ruina personal (amenazas), y los contadores globales de Gloria y Ruina. Clic gasta 1, clic derecho gana 1. Gloria solo es editable por el DJ o si el ajuste del sistema «Allow Players To Edit Glory» está activo; la Ruina global, solo por el DJ.
- Descripción: arquetipo, Nivel y Rango (agentes) o especie y tamaño de turba (amenazas).
- El botón de iniciativa se adapta a la iniciativa alterna de W&G: unirse al combate, actuar ahora, terminar turno o arrebatar la iniciativa. Si el mundo usa la regla opcional de tirar iniciativa, tira iniciativa.

**Paneles de acción** (con marcadores por ronda; clic derecho en ellos para devolver una acción)
- **Acción de combate**: conjuntos de armas, panel de armas (cuerpo a cuerpo / distancia), poderes psíquicos de acción o completa, talentos con prueba, habilidades y mutaciones; Ataque total, Defensa total (usan los efectos del sistema y lo anuncian en el chat), Carga y Esperar.
- **Acción simple**: poderes simples, equipo con prueba, Recargar (sólo aparece si un arma equipada está descargada) y Preparar.
- **Movimiento**: poderes de movimiento, Correr, Esprintar, Retirada, Cobertura parcial/total (excluyentes) y Derribado.
- **Libres y reflejas**: poderes libres, gritos de guerra, reacciones y habilidades de Determinación de amenazas, prueba de Convicción (Corrupción o Mutación) y prueba de Resolución. La Determinación no tiene botón propio porque el sistema la automatiza al recibir daño; sigue disponible en el cajón.
- **Turno**: «Terminar turno» cuando eres el combatiente activo.

Los ataques sólo gastan acción si la tirada se realiza (cancelar el diálogo no la gasta). Las tiradas usan siempre los métodos del sistema (`setupWeaponTest`, `setupPowerTest`, `setupAbilityRoll`, `setupAttributeTest`, `setupSkillTest`, `setupGenericTest`), así que los diálogos, la Ira, el gasto de Ruina de las amenazas y la recarga funcionan como desde la hoja.

**Mensajes de chat**: las acciones anunciadas muestran su icono en el rojo del sistema (#892e29) y un enlace a la página de reglas correspondiente del compendio del Core Rulebook (Carga, Correr, Esprintar, Retirada, Esperar, Defensa total, Ataque total y Acciones simples). Los tooltips enlazan además Cobertura, Derribado, Convicción (pruebas de Corrupción) y Resolución, también en el cajón. Requiere el módulo `wng-core` activo.

**Cajón** (lateral del retrato)
- Atributos y habilidades con su total, clicables para tirar.
- Pruebas: Determinación, Resolución, Convicción, Sigilo e Influencia; y valores de combate (Defensa, Resiliencia, Percepción pasiva, Velocidad, Tamaño, Corrupción).

**Movimiento**: la barra de movimiento usa la Velocidad (o la de vuelo) dividida entre la distancia de la casilla de la escena.

**Conjuntos de armas**: arrastra armas a los tres conjuntos. Por defecto se rellenan con las armas equipadas. Al elegir un conjunto se equipan sus armas y se desequipan las de los otros (desactivable).

**Tooltips**: daño, DE, PA, alcance, ráfaga, munición, rasgos, ND, activación, duración, coste de Ruina y descripción. Clic derecho en un objeto abre su hoja; Mayús + clic derecho lo envía al chat.

## Ajustes

- Compendio de reglas (compendio al que apuntan los enlaces; por defecto `Compendium.wng-core.journals`, del módulo del Core Rulebook; vacío para ocultarlos)
- Contar acciones por ronda
- Equipar al cambiar de conjunto de armas
- Mostrar acciones especiales
- Mostrar todos los talentos (por defecto sólo los que tienen prueba)
- Mostrar recursos en el retrato
- Panel de macros

## Idiomas

Español e inglés. Los nombres de atributos, habilidades, categorías y tipos de habilidad se toman de la configuración del sistema, así que se muestran en el idioma que tenga el sistema W&G.

## Instalación desde Foundry

En **Add-on Modules → Install Module**, pega esta URL de manifiesto:

```
https://github.com/Gorka-de-Ituroitz/enhancedcombathud-wrath-and-glory/releases/latest/download/module.json
```

## Publicar una versión nueva

1. Sube el número de `version` en `module.json` y haz commit.
2. En GitHub, crea una *release* con la etiqueta `vX.Y.Z` (por ejemplo `v1.2.3`).
3. La acción **Release** adjunta automáticamente `module.json` y `module.zip` a la release, y Foundry detectará la actualización.

## Licencia

[MIT](LICENSE). Requiere el módulo Argon - Combat HUD (CORE) de theripper93 y el sistema Wrath & Glory, que tienen sus propias licencias.
