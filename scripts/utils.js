export const MODULE_ID = "enhancedcombathud-wrath-and-glory";
export const SYSTEM_ID = "wrath-and-glory";

export const ARGON_ICONS = "modules/enhancedcombathud/icons";
export const WNG_EFFECT_ICONS = "systems/wrath-and-glory/assets/icons/effects";

export const ATTRIBUTES = ["strength", "toughness", "agility", "initiative", "willpower", "intellect", "fellowship"];

/** Tipos de panel de acción (economía de acciones de W&G). */
export const PANEL = {
    COMBAT: "combat",
    SIMPLE: "simple",
    MOVEMENT: "movement",
    FREE: "free",
};

/** Activación de poderes psíquicos -> panel. */
export const POWER_ACTIVATION_PANEL = {
    action: PANEL.COMBAT,
    full: PANEL.COMBAT,
    simple: PANEL.SIMPLE,
    movement: PANEL.MOVEMENT,
    free: PANEL.FREE,
};

/** Tipo de habilidad de amenaza -> panel. */
export const ABILITY_TYPE_PANEL = {
    "": PANEL.COMBAT,
    action: PANEL.COMBAT,
    ruin: PANEL.COMBAT,
    wrath: PANEL.COMBAT,
    annihilation: PANEL.COMBAT,
    complication: PANEL.COMBAT,
    battlecry: PANEL.FREE,
    reaction: PANEL.FREE,
    determination: PANEL.FREE,
};

export function loc(key, data) {
    return data ? game.i18n.format(key, data) : game.i18n.localize(key);
}

/** Etiqueta ya traducida de la configuración del sistema (game.wng.config) con respaldo. */
export function wngLabel(group, key, fallback) {
    const value = game.wng?.config?.[group]?.[key];
    if (value) return game.i18n.localize(value);
    return fallback ?? key;
}

export function signed(n) {
    n = Number(n) || 0;
    return n >= 0 ? `+${n}` : `${n}`;
}

/** Color para un valor "consumido" (Heridas/Shock cuentan hacia arriba en W&G). */
export function damageColor(value, max) {
    if (!max) return "rgb(255 255 255)";
    const pct = value / max;
    if (pct >= 1) return "rgb(255 40 40)";
    if (pct >= 0.66) return "rgb(255 120 0)";
    if (pct >= 0.33) return "rgb(255 200 0)";
    return "rgb(0 255 170)";
}

export function items(actor, ...types) {
    return actor?.items?.filter((i) => types.includes(i.type)) ?? [];
}

export function hasTest(item) {
    return !!item?.system?.test?.type;
}

export function sortByName(a, b) {
    return a.name.localeCompare(b.name);
}

/** Agrupa una lista plana de botones de dos en dos con SplitButton. */
export function splitButtons(ARGON, arr) {
    const out = [];
    for (let i = 0; i < arr.length; i += 2) {
        out.push(arr[i + 1] ? new ARGON.MAIN.BUTTONS.SplitButton(arr[i], arr[i + 1]) : arr[i]);
    }
    return out;
}

/** Combate activo de W&G (iniciativa alterna) para el actor. */
export function getCombatant(actor, token) {
    const combat = game.combat;
    if (!combat) return null;
    if (token?.combatant) return token.combatant;
    return combat.combatants.find((c) => c.actorId === actor?.id) ?? null;
}

export function usesAlternatingInitiative() {
    return !game.settings.get(SYSTEM_ID, "initiativeRollOption");
}

export async function enrich(text, relativeTo) {
    if (!text) return "";
    const editor = foundry.applications?.ux?.TextEditor?.implementation ?? TextEditor;
    return editor.enrichHTML(text, { relativeTo, secrets: relativeTo?.isOwner ?? false });
}

export async function chatAction(actor, token, title, text, img, link = "") {
    // El icono se pinta con una máscara CSS para colorearlo con el color del sistema.
    const icon = img ? `<span class="ech-wng-chat-icon" style="-webkit-mask-image: url('${img}'); mask-image: url('${img}')"></span>` : "";
    const content = `
        <div class="ech-wng-chat">
            <header>${icon}<h3>${title}</h3></header>
            ${text ? `<p>${text}</p>` : ""}
            ${link ? `<p class="ech-wng-chat-ref"><i class="fa-solid fa-book"></i> ${link}</p>` : ""}
        </div>`;
    return ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor, token: token?.document ?? token }),
        content,
    });
}

/* -------------------------------------------- */
/*  Contador de acciones por ronda               */
/* -------------------------------------------- */

const _usage = new Map();

function usageKey(actor, type) {
    const combat = game.combat;
    return `${combat?.id}|${combat?.round}|${actor?.id}|${type}`;
}

export function getUsed(actor, type) {
    return _usage.get(usageKey(actor, type)) ?? 0;
}

export function addUsed(actor, type, n = 1) {
    const key = usageKey(actor, type);
    _usage.set(key, Math.max(0, (_usage.get(key) ?? 0) + n));
}

export function resetUsed(actor) {
    for (const key of [..._usage.keys()]) {
        if (key.split("|")[2] === actor?.id) _usage.delete(key);
    }
}
