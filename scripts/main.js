import { MODULE_ID, SYSTEM_ID } from "./utils.js";
import { registerArgonHud } from "./hud.js";

/* -------------------------------------------- */
/*  Ajustes                                      */
/* -------------------------------------------- */

Hooks.once("init", () => {
    const reg = (key, data) => game.settings.register(MODULE_ID, key, {
        name: `ECHWNG.Settings.${key}.Name`,
        hint: `ECHWNG.Settings.${key}.Hint`,
        config: true,
        ...data,
    });

    reg("rulesPack", {
        scope: "world", type: String, default: "Compendium.wng-core.journals",
    });
    reg("trackActions", {
        scope: "world", type: Boolean, default: true,
        onChange: () => ui.ARGON?.refresh?.(),
    });
    reg("switchEquip", {
        scope: "world", type: Boolean, default: true,
    });
    reg("showSpecialActions", {
        scope: "client", type: Boolean, default: true,
        onChange: () => ui.ARGON?.refresh?.(),
    });
    reg("showAllTalents", {
        scope: "client", type: Boolean, default: false,
        onChange: () => ui.ARGON?.refresh?.(),
    });
    reg("showResources", {
        scope: "client", type: Boolean, default: true,
        onChange: () => ui.ARGON?.components?.portrait?.render?.(),
    });
    reg("macroPanel", {
        scope: "client", type: Boolean, default: false,
        requiresReload: true,
    });
});

/* -------------------------------------------- */
/*  Integración con Argon                        */
/* -------------------------------------------- */

// argonInit se dispara en "ready", al construir el CoreHud. Hay que escuchar antes.
Hooks.on("argonInit", (CoreHUD) => {
    if (game.system.id !== SYSTEM_ID) return;
    registerArgonHud(CoreHUD);
});

/* -------------------------------------------- */
/*  Refrescos específicos de W&G                 */
/* -------------------------------------------- */

const hudActor = () => ui.ARGON?._actor;

// La munición es un objeto aparte: al cambiar su cantidad hay que repintar las armas que la usan.
Hooks.on("updateItem", (item) => {
    if (!ui.ARGON || item.parent !== hudActor()) return;
    if (!["ammo", "weapon"].includes(item.type)) return;
    for (const btn of ui.ARGON.itemButtons ?? []) {
        const weapon = btn.item;
        if (weapon?.type !== "weapon") continue;
        if (weapon === item || weapon.system?.ammo?.id === item.id) btn.render();
    }
    // "Recargar" sólo aparece si algún arma equipada necesita recarga.
    if (item.type === "weapon") refreshSpecialButtons();
});

// Condiciones (Defensa total, Ataque total, cobertura, derribado...) -> estado visual de los botones especiales.
for (const hook of ["createActiveEffect", "deleteActiveEffect", "updateActiveEffect"]) {
    Hooks.on(hook, (effect) => {
        if (effect.parent === hudActor()) refreshSpecialButtons();
    });
}

// Gloria y Ruina globales viven en ajustes del mundo del sistema.
Hooks.on("updateSetting", (setting) => {
    if (!ui.ARGON?._actor) return;
    if ([`${SYSTEM_ID}.glory`, `${SYSTEM_ID}.ruin`].includes(setting.key)) {
        ui.ARGON.components?.portrait?.render?.();
    }
});

// La iniciativa de W&G se gestiona con flags del combatiente (actual / siguiente / completado).
Hooks.on("updateCombatant", (combatant) => refreshCombatPanels(combatant));
Hooks.on("updateCombat", () => refreshCombatPanels(null, true));
Hooks.on("createCombatant", (combatant) => refreshCombatPanels(combatant, true));
Hooks.on("deleteCombatant", (combatant) => refreshCombatPanels(combatant, true));

function refreshCombatPanels(combatant, portraitToo = false) {
    if (!ui.ARGON?._actor) return;
    for (const panel of ui.ARGON.components?.main ?? []) {
        if (panel.isWNGPassPanel) panel.render();
        else panel.updateActionUse?.();
    }
    refreshSpecialButtons();
    if (portraitToo || combatant?.actorId === ui.ARGON._actor.id) ui.ARGON.components?.portrait?.render?.();
}

function refreshSpecialButtons() {
    const panels = ui.ARGON?.components?.main ?? [];
    for (const panel of panels) {
        for (const btn of panel._buttons ?? []) {
            for (const b of [btn, btn.button1, btn.button2]) {
                if (b?.isWNGSpecial) b.render();
            }
        }
        panel.updateVisibility?.();
    }
}
