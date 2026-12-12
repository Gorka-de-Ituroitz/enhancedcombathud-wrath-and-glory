import {
    MODULE_ID, SYSTEM_ID, ARGON_ICONS, WNG_EFFECT_ICONS, ATTRIBUTES, PANEL,
    POWER_ACTIVATION_PANEL, ABILITY_TYPE_PANEL,
    loc, wngLabel, damageColor, items, hasTest, sortByName, splitButtons,
    getCombatant, usesAlternatingInitiative, enrich, chatAction,
    getUsed, addUsed,
} from "./utils.js";

const safe = (fn, fallback = undefined) => {
    try { return fn(); } catch (e) { return fallback; }
};

/** Esquema de color de Argon por tipo de panel. */
const PANEL_COLOR = {
    [PANEL.COMBAT]: 0,   // acción principal
    [PANEL.SIMPLE]: 1,   // "acción adicional"
    [PANEL.MOVEMENT]: 2, // "acción libre"
    [PANEL.FREE]: 3,     // "reacción"
};

export function registerArgonHud(CoreHUD) {
    const ARGON = CoreHUD.ARGON;

    /* ================================================================== */
    /*  Utilidades internas                                                */
    /* ================================================================== */

    /** Sube por la jerarquía de componentes hasta el panel de acción y gasta su acción. */
    function consumeFor(component) {
        let node = component;
        while (node) {
            if (typeof node.consumeAction === "function") return node.consumeAction();
            node = node._parent;
        }
    }

    function itemTypeLabel(item) {
        const key = CONFIG.Item.typeLabels?.[item.type];
        return key ? game.i18n.localize(key) : item.type;
    }

    function testLabel(test) {
        if (!test?.type) return null;
        const spec = test.specification;
        let name;
        if (test.type === "skill") name = wngLabel("skills", spec, spec);
        else if (test.type === "attribute") name = wngLabel("attributes", spec, spec);
        else name = wngLabel("testTypes", test.type, test.type);
        if (test.type !== "skill" && test.type !== "attribute" && spec) name += ` (${spec})`;
        const dn = Number.isNumeric(test.dn) ? ` · ${loc("ECHWNG.Tooltip.DN")} ${test.dn}` : "";
        return `${name}${dn}`;
    }

    async function getItemTooltip(item) {
        if (!item) return null;
        const s = item.system;
        const actor = item.actor;
        const details = [];
        let subtitle = itemTypeLabel(item);
        let traits = [];
        const add = (label, value) => {
            if (value === undefined || value === null || value === "" || value === "-") return;
            details.push({ label, value });
        };

        if (item.type === "weapon") {
            subtitle = wngLabel("weaponCategory", s.category, subtitle);
            add("ECHWNG.Tooltip.Damage", safe(() => s.damage.formatted));
            add("ECHWNG.Tooltip.ED", safe(() => s.damage.ED));
            add("ECHWNG.Tooltip.AP", safe(() => s.damage.AP));
            add("ECHWNG.Tooltip.Range", safe(() => s.Range));
            if (s.isRanged && safe(() => s.hasSalvo)) add("ECHWNG.Tooltip.Salvo", s.salvo);
            const ammo = safe(() => s.Ammo);
            if (ammo?.system && ammo.id !== item.id) add("ECHWNG.Tooltip.Ammo", `${ammo.name} (${ammo.system.quantity ?? 0})`);
            if (s.needsReload) add("ECHWNG.Tooltip.Status", loc("ECHWNG.Tooltip.NeedsReload"));
            traits = safe(() => s.traits.formatted, []) ?? [];
        }
        else if (item.type === "psychicPower") {
            subtitle = s.discipline || subtitle;
            add("ECHWNG.Tooltip.DN", s.dn);
            add("ECHWNG.Tooltip.Activation", wngLabel("powerActivations", s.activation, s.activation));
            add("ECHWNG.Tooltip.Duration", s.duration);
            add("ECHWNG.Tooltip.Range", s.range);
            if (s.multiTarget) add("ECHWNG.Tooltip.MultiTarget", loc("Yes"));
            if (s.damage?.enabled) {
                add("ECHWNG.Tooltip.Damage", safe(() => s.damage.formatted));
                add("ECHWNG.Tooltip.ED", safe(() => s.damage.ED));
                add("ECHWNG.Tooltip.AP", safe(() => s.damage.AP));
            }
            traits = safe(() => s.traits.formatted, []) ?? [];
        }
        else {
            if (item.type === "ability" && s.abilityType) subtitle = wngLabel("abilityTypes", s.abilityType, subtitle);
            if (hasTest(item)) add("ECHWNG.Tooltip.Test", testLabel(s.test));
            if (item.type === "ability" && actor?.type === "threat" && s.cost) add("ECHWNG.Tooltip.RuinCost", s.cost);
            if (item.type === "talent" && s.uses?.max) add("ECHWNG.Tooltip.Uses", `${s.uses.current ?? 0} / ${s.uses.max}`);
            if (s.damage?.enabled) {
                add("ECHWNG.Tooltip.Damage", safe(() => s.damage.formatted));
                add("ECHWNG.Tooltip.ED", safe(() => s.damage.ED));
                add("ECHWNG.Tooltip.AP", safe(() => s.damage.AP));
            }
            if (["gear", "ammo"].includes(item.type)) add("ECHWNG.Tooltip.Quantity", s.quantity);
            traits = safe(() => s.traits?.formatted, []) ?? [];
        }

        return {
            title: item.name,
            subtitle,
            description: await enrich(s.description, item),
            details,
            propertiesLabel: "ECHWNG.Tooltip.Traits",
            properties: traits.filter(Boolean).map((t) => ({ label: t })),
        };
    }

    async function toggleCondition(actor, id) {
        if (actor.hasCondition(id)) {
            await actor.removeCondition(id);
            return false;
        }
        await actor.addCondition(id);
        return true;
    }

    /* ================================================================== */
    /*  Retrato                                                            */
    /* ================================================================== */

    class WNGPortraitPanel extends ARGON.PORTRAIT.PortraitPanel {
        get description() {
            const a = this.actor;
            const parts = [];
            if (a.type === "agent") {
                const archetype = a.itemTypes?.archetype?.[0]?.name || a.system.bio?.archetype;
                if (archetype) parts.push(archetype);
                const adv = a.system.advances ?? {};
                parts.push(`${loc("ECHWNG.Portrait.Tier")} ${adv.tier ?? 0}`);
                parts.push(`${loc("ECHWNG.Portrait.Rank")} ${adv.rank ?? 0}`);
            } else {
                const species = a.itemTypes?.species?.[0]?.name || a.system.bio?.species;
                if (species) parts.push(species);
                if (safe(() => a.isMob)) parts.push(`${loc("ECHWNG.Portrait.Mob")} ${a.system.mob?.value}`);
            }
            return parts.join(" · ");
        }

        get isDead() {
            return !!this.actor.statuses?.has("dead");
        }

        get isDying() {
            return false;
        }

        async getStatBlocks() {
            const c = this.actor.system.combat;
            const blocks = [];
            const w = c.wounds;
            blocks.push([
                { text: `${w.value ?? 0}`, color: damageColor(w.value, w.max) },
                { text: "/" },
                { text: `${w.max ?? 0}` },
                { text: loc("ECHWNG.Portrait.Wounds") },
            ]);
            const sh = c.shock;
            if (sh?.max) {
                blocks.push([
                    { text: `${sh.value ?? 0}`, color: damageColor(sh.value, sh.max) },
                    { text: "/" },
                    { text: `${sh.max}` },
                    { text: loc("ECHWNG.Portrait.Shock") },
                ]);
            }
            // Defensa y Resiliencia van en la columna lateral (ver _renderSideColumn).
            return blocks;
        }

        async _getButtons() {
            const buttons = await super._getButtons();
            const idx = buttons.findIndex((b) => b.id === "roll-initiative");
            const init = this._getInitiativeButton();
            if (idx >= 0) {
                if (init) buttons[idx] = init;
                else buttons.splice(idx, 1);
            }
            return buttons;
        }

        /** El botón de iniciativa se adapta a la iniciativa alterna de W&G. */
        _getInitiativeButton() {
            const combatant = getCombatant(this.actor, this.token);
            const tokenDoc = this.token?.document;

            if (!combatant) {
                if (!tokenDoc) return null;
                return {
                    id: "roll-initiative",
                    icon: "fas fa-swords",
                    label: loc("ECHWNG.Portrait.JoinCombat"),
                    onClick: async () => {
                        try {
                            await TokenDocument.implementation.createCombatants([tokenDoc]);
                        } catch (e) {
                            ui.notifications.warn(loc("ECHWNG.Notify.NoCombat"));
                        }
                    },
                };
            }

            const combat = combatant.combat ?? game.combat;
            if (!usesAlternatingInitiative()) {
                return {
                    id: "roll-initiative",
                    icon: "fas fa-dice-d6",
                    label: loc("ECHWNG.Portrait.RollInitiative"),
                    onClick: () => this.actor.rollInitiative({ rerollInitiative: true, createCombatants: true }),
                };
            }

            if (!combat?.started) {
                return {
                    id: "roll-initiative",
                    icon: "fas fa-hourglass-half",
                    label: loc("ECHWNG.Portrait.CombatNotStarted"),
                    onClick: () => ui.notifications.info(loc("ECHWNG.Portrait.CombatNotStarted")),
                };
            }

            if (combatant.isCurrent) {
                return {
                    id: "roll-initiative",
                    icon: "fas fa-hourglass-end",
                    label: loc("ECHWNG.Portrait.EndTurn"),
                    onClick: () => combat.activate(combatant.id),
                };
            }

            if (combatant.isPending) {
                const someoneActing = !!combat.currentCombatant;
                if (someoneActing) {
                    return {
                        id: "roll-initiative",
                        icon: "fas fa-hand-back-fist",
                        label: loc("ECHWNG.Portrait.Seize"),
                        onClick: async () => {
                            const ok = await foundry.applications.api.DialogV2.confirm({
                                window: { title: loc("ECHWNG.Portrait.Seize") },
                                content: `<p>${loc("ECHWNG.Portrait.SeizeConfirm")}</p>`,
                            });
                            if (ok) combat.seize(combatant.id);
                        },
                    };
                }
                return {
                    id: "roll-initiative",
                    icon: "fas fa-play",
                    label: loc("ECHWNG.Portrait.TakeTurn"),
                    onClick: () => combat.activate(combatant.id),
                };
            }

            const statusKey = combatant.isNext ? "ECHWNG.Portrait.StatusNext" : "ECHWNG.Portrait.StatusDone";
            return {
                id: "roll-initiative",
                icon: combatant.isNext ? "fas fa-forward" : "fas fa-check",
                label: loc(statusKey),
                onClick: () => ui.notifications.info(loc(statusKey)),
            };
        }

        async _renderInner(...args) {
            await super._renderInner(...args);
            this._renderSideColumn();
        }

        /**
         * Columna lateral: Defensa y Resiliencia (siempre) y, si el ajuste lo permite,
         * Ira, Fe, Ruina personal y los contadores globales de Gloria y Ruina.
         */
        _renderSideColumn() {
            const a = this.actor;
            const r = a.system.resources ?? {};
            const c = a.system.combat ?? {};
            const isGM = game.user.isGM;
            const playersEditGlory = safe(() => game.settings.get(SYSTEM_ID, "playerCounterEdit"), false);
            const counter = game.counter;
            const entries = [
                {
                    key: "defence", icon: "fa-solid fa-shield-halved", stat: true,
                    label: loc("ECHWNG.Drawer.Defence"), value: c.defence?.total ?? 0,
                },
                {
                    key: "resilience", icon: "fa-solid fa-shield", stat: true,
                    label: loc("ECHWNG.Drawer.Resilience"),
                    value: `${c.resilience?.total ?? 0}${c.resilience?.invulnerable ? "*" : ""}`,
                },
            ];
            const showResources = game.settings.get(MODULE_ID, "showResources");

            const updatePath = (path, min, max) => async (diff) => {
                const current = foundry.utils.getProperty(a, path) ?? 0;
                const next = Math.clamp(current + diff, min, max ?? Infinity);
                if (next !== current) await a.update({ [path]: next });
            };

            if (showResources && a.type === "agent") {
                entries.push({
                    key: "wrath", icon: "fa-solid fa-fire-flame-curved",
                    label: loc("ECHWNG.Resources.Wrath"), value: r.wrath ?? 0,
                    change: updatePath("system.resources.wrath", 0),
                });
                if (r.faith?.total) {
                    entries.push({
                        key: "faith", icon: "fa-solid fa-hands-praying",
                        label: loc("ECHWNG.Resources.Faith"), value: `${r.faith.current ?? 0}/${r.faith.total}`,
                        change: updatePath("system.resources.faith.current", 0, r.faith.total),
                    });
                }
            }
            if (showResources && a.type === "threat") {
                entries.push({
                    key: "personal-ruin", icon: "fa-solid fa-skull",
                    label: loc("ECHWNG.Resources.PersonalRuin"), value: r.ruin ?? 0,
                    change: updatePath("system.resources.ruin", 0),
                });
            }
            if (showResources && counter) {
                entries.push({
                    key: "glory", icon: "fa-solid fa-crown",
                    label: loc("ECHWNG.Resources.Glory"), value: safe(() => counter.glory, 0),
                    change: (isGM || playersEditGlory) ? (diff) => counter.change(diff, "glory", a) : null,
                });
                entries.push({
                    key: "ruin", icon: "fa-solid fa-skull-crossbones",
                    label: loc("ECHWNG.Resources.Ruin"), value: safe(() => counter.ruin, 0),
                    change: isGM ? (diff) => game.wng.RuinGloryCounter.changeCounter(diff, "ruin") : null,
                });
            }
            if (!entries.length) return;

            const col = document.createElement("div");
            col.classList.add("ech-wng-resources");
            // Modo compacto de Argon (hudStyle "fantasy"): fila de chips dentro del retrato en vez de columna superpuesta.
            if (ui.ARGON?.isFantasy) col.classList.add("ech-wng-resources-compact");
            for (const e of entries) {
                const el = document.createElement("div");
                el.classList.add("ech-wng-resource", `ech-wng-${e.key}`);
                if (!e.change) el.classList.add("ech-wng-readonly");
                if (e.stat) el.classList.add("ech-wng-stat");
                const hint = e.change ? `<br><small>${loc("ECHWNG.Resources.Hint")}</small>` : "";
                el.dataset.tooltip = `${e.label}: ${e.value}${hint}`;
                el.innerHTML = `<i class="${e.icon}"></i><span>${e.value}</span>`;
                if (e.change) {
                    el.addEventListener("click", (ev) => { ev.preventDefault(); ev.stopPropagation(); e.change(-1); });
                    el.addEventListener("contextmenu", (ev) => { ev.preventDefault(); ev.stopPropagation(); e.change(+1); });
                }
                col.appendChild(el);
            }
            this.element.appendChild(col);
        }
    }

    /* ================================================================== */
    /*  Cajón: atributos, habilidades y pruebas                            */
    /* ================================================================== */

    class WNGDrawerButton extends ARGON.DRAWER.DrawerButton {
        constructor(buttons, tooltip = null) {
            super(buttons);
            this._wngTooltip = tooltip;
        }

        get hasTooltip() {
            return !!this._wngTooltip;
        }

        async getTooltipData() {
            const tip = this._wngTooltip;
            if (!tip) return null;
            let description = tip.description ?? "";
            const link = ruleLink(tip.ref, tip.linkLabel);
            if (link) description = `<p>${description}</p><p>${loc("ECHWNG.Special.SeeRules")}: ${link}</p>`;
            return { ...tip, description: await enrich(description, this.actor) };
        }
    }

    class WNGDrawerPanel extends ARGON.DRAWER.DrawerPanel {
        get title() {
            return loc("ECHWNG.Drawer.Title");
        }

        get categories() {
            const a = this.actor;
            const attrs = a.system.attributes ?? {};
            const skills = a.system.skills ?? {};
            const c = a.system.combat ?? {};
            const right = "display:flex;justify-content:flex-end;";

            const attributeButtons = ATTRIBUTES.filter((k) => attrs[k]).map((k) => {
                const roll = () => a.setupAttributeTest(k);
                return new WNGDrawerButton([
                    { label: wngLabel("attributes", k), onClick: roll },
                    { label: `${attrs[k].total}`, onClick: roll, style: right },
                ]);
            });

            const skillButtons = Object.keys(skills)
                .map((k) => ({ k, label: wngLabel("skills", k) }))
                .sort((x, y) => x.label.localeCompare(y.label))
                .map(({ k, label }) => {
                    const sk = skills[k];
                    const roll = () => a.setupSkillTest(k);
                    const abbr = wngLabel("attributeAbbrev", sk.attribute, sk.attribute);
                    return new WNGDrawerButton([
                        { label: `${label} <span class="ech-wng-dim">(${abbr})</span>`, onClick: roll },
                        { label: `${sk.rating ?? 0}`, style: "display:flex;justify-content:center;" },
                        { label: `${sk.total}`, onClick: roll, style: right },
                    ]);
                });

            const testDef = (labelKey, value, type, hintKey, ref) => new WNGDrawerButton(
                [
                    { label: loc(labelKey), onClick: () => a.setupGenericTest(type) },
                    { label: `${value ?? 0}`, onClick: () => a.setupGenericTest(type), style: right },
                ],
                hintKey ? { title: loc(labelKey), description: loc(hintKey), ref, linkLabel: labelKey } : null,
            );

            const testButtons = [
                testDef("ECHWNG.Drawer.Determination", c.determination?.total, "determination", "ECHWNG.Drawer.DeterminationHint"),
                testDef("ECHWNG.Drawer.Resolve", c.resolve?.total, "resolve", "ECHWNG.Drawer.ResolveHint", RULES.resolve),
                testDef("ECHWNG.Drawer.Conviction", c.conviction?.total, "conviction", "ECHWNG.Drawer.ConvictionHint", RULES.corruption),
                testDef("ECHWNG.Drawer.Stealth", c.stealth, "stealth"),
            ];
            if (a.type === "agent") testButtons.push(testDef("ECHWNG.Drawer.Influence", a.system.resources?.influence, "influence"));

            const stat = (labelKey, value) => new WNGDrawerButton([
                { label: loc(labelKey) },
                { label: `${value ?? "-"}`, style: right },
            ]);
            const statButtons = [
                stat("ECHWNG.Drawer.Defence", c.defence?.total),
                stat("ECHWNG.Drawer.Resilience", c.resilience?.total),
                stat("ECHWNG.Drawer.PassiveAwareness", c.passiveAwareness?.total),
                stat("ECHWNG.Drawer.Speed", c.fly ? `${c.speed} / ${c.fly} ${loc("ECHWNG.Drawer.FlyAbbr")}` : c.speed),
                stat("ECHWNG.Drawer.Size", wngLabel("size", c.size, c.size || "-")),
            ];
            if (a.type === "agent") statButtons.push(stat("ECHWNG.Drawer.Corruption", a.system.corruption?.current));

            return [
                {
                    title: loc("ECHWNG.Drawer.AttributesSkills"),
                    categories: [
                        {
                            gridCols: "7fr 2fr",
                            captions: [{ label: loc("ECHWNG.Drawer.Attributes"), align: "left" }, { label: loc("ECHWNG.Drawer.Total"), align: "right" }],
                            buttons: attributeButtons,
                        },
                        {
                            gridCols: "6fr 2fr 2fr",
                            captions: [
                                { label: loc("ECHWNG.Drawer.Skills"), align: "left" },
                                { label: loc("ECHWNG.Drawer.Rating"), align: "center" },
                                { label: loc("ECHWNG.Drawer.Total"), align: "right" },
                            ],
                            buttons: skillButtons,
                        },
                    ],
                },
                {
                    title: loc("ECHWNG.Drawer.TestsStats"),
                    categories: [
                        {
                            gridCols: "7fr 2fr",
                            captions: [{ label: loc("ECHWNG.Drawer.Tests"), align: "left" }, { label: loc("ECHWNG.Drawer.Pool"), align: "right" }],
                            buttons: testButtons,
                        },
                        {
                            gridCols: "7fr 3fr",
                            captions: [{ label: loc("ECHWNG.Drawer.CombatStats"), align: "left" }, { label: loc("ECHWNG.Drawer.Value"), align: "right" }],
                            buttons: statButtons,
                        },
                    ],
                },
            ];
        }
    }

    /* ================================================================== */
    /*  Botones                                                            */
    /* ================================================================== */

    class WNGItemButton extends ARGON.MAIN.BUTTONS.ItemButton {
        constructor({ color = null, ...args }) {
            super(args);
            this._color = color;
        }

        get colorScheme() {
            return this._color;
        }

        get hasTooltip() {
            return true;
        }

        async getTooltipData() {
            return getItemTooltip(this.item);
        }

        get quantity() {
            const it = this.item;
            if (!it) return null;
            const s = it.system;
            if (it.type === "weapon") {
                if (s.category === "grenade-missile") return s.quantity ?? null;
                const ammo = safe(() => s.Ammo);
                if (s.isRanged && ammo?.system && ammo.id !== it.id) return ammo.system.quantity ?? 0;
                return null;
            }
            if (it.type === "talent" && s.uses?.max && Number.isNumeric(s.uses.current)) return s.uses.current;
            if (["gear", "ammo"].includes(it.type)) return s.quantity ?? null;
            return null;
        }

        get ranges() {
            const it = this.item;
            const s = it?.system;
            if (!s) return { normal: null, long: null };
            if (it.type === "weapon") {
                if (s.isMelee) return { normal: s.range?.melee || 1, long: null };
                if (s.category === "grenade-missile") {
                    const r = safe(() => s.Range);
                    return { normal: Number.isNumeric(r) ? Number(r) : null, long: null };
                }
                return { normal: s.range?.medium || s.range?.short || null, long: s.range?.long || null };
            }
            if (it.type === "psychicPower") {
                const n = parseFloat(s.range);
                return { normal: Number.isFinite(n) ? n : null, long: null };
            }
            return { normal: null, long: null };
        }

        get targets() {
            const it = this.item;
            if (!it) return 0;
            if (it.type === "weapon") return 1;
            if (it.type === "psychicPower") return this.ranges.normal ? 1 : 0;
            return 0;
        }

        async _renderInner() {
            await super._renderInner();
            if (this.item?.type === "weapon") this.element.classList.toggle("ech-wng-unloaded", !!this.item.system.needsReload);
        }

        async _onLeftClick(event) {
            const item = this.item;
            const actor = this.actor;
            if (!item || !actor) return;
            let result;
            try {
                if (item.type === "weapon") result = await actor.setupWeaponTest(item);
                else if (item.type === "psychicPower") result = await actor.setupPowerTest(item);
                else {
                    await actor.setupAbilityRoll(item);
                    result = true;
                }
            } catch (err) {
                console.error(`${MODULE_ID} |`, err);
                return;
            }
            const ok = Array.isArray(result) ? result.some(Boolean) : !!result;
            if (ok) consumeFor(this);
        }

        async _onRightClick(event) {
            if (event?.shiftKey) return this.item?.postItem?.();
            this.item?.sheet?.render(true);
        }
    }

    class WNGButtonPanelButton extends ARGON.MAIN.BUTTONS.ButtonPanelButton {
        /**
         * @param {object} o
         * @param {string} o.id      identificador estable (para recordar si estaba abierto)
         * @param {string} o.label   clave i18n
         * @param {string} o.icon
         * @param {number} o.color
         * @param {Array<{label?:string, items:Item[]}>} o.groups
         */
        constructor({ id, label, icon, color = 0, groups }) {
            super();
            this._wngId = id;
            this._label = label;
            this._icon = icon;
            this._color = color;
            this._groups = groups.filter((g) => g.items?.length);
        }

        get id() {
            return `wng-${this._wngId}`;
        }

        get label() {
            return this._label;
        }

        get icon() {
            return this._icon;
        }

        get colorScheme() {
            return this._color;
        }

        get hasContents() {
            return this._groups.length > 0;
        }

        async _getPanel() {
            const groups = this._groups;
            const makeButtons = (list) => list.map((item) => new WNGItemButton({ item }));
            if (groups.length === 1 && !groups[0].label) {
                return new ARGON.MAIN.BUTTON_PANELS.ButtonPanel({ id: this.id, buttons: makeButtons(groups[0].items) });
            }
            return new ARGON.MAIN.BUTTON_PANELS.ACCORDION.AccordionPanel({
                id: this.id,
                accordionPanelCategories: groups.map((g) => new ARGON.MAIN.BUTTON_PANELS.ACCORDION.AccordionPanelCategory({
                    label: g.label ?? "",
                    buttons: makeButtons(g.items),
                })),
            });
        }
    }

    class WNGSpecialActionButton extends ARGON.MAIN.BUTTONS.ActionButton {
        constructor(def, color = 0) {
            super();
            this.def = def;
            this._color = color;
        }

        get isWNGSpecial() {
            return true;
        }

        get label() {
            return this.def.label;
        }

        get icon() {
            return this.def.icon;
        }

        get colorScheme() {
            return this._color;
        }

        get visible() {
            if (!this.actor) return false;
            return this.def.visible ? !!this.def.visible(this.actor, this.token) : true;
        }

        get hasTooltip() {
            return true;
        }

        async getTooltipData() {
            let description = typeof this.def.description === "function" ? this.def.description(this.actor) : loc(this.def.description);
            const link = ruleLink(this.def.ref, this.def.label);
            if (link) description = `<p>${description}</p><p>${loc("ECHWNG.Special.SeeRules")}: ${link}</p>`;
            description = await enrich(description, this.actor);
            return {
                title: loc(this.def.label),
                subtitle: this.def.subtitle ? loc(this.def.subtitle) : "",
                description,
                details: [],
            };
        }

        async _renderInner() {
            await super._renderInner();
            const active = !!this.def.active?.(this.actor);
            this.element.classList.toggle("ech-wng-active", active);
        }

        async _onLeftClick(event) {
            let consumed;
            try {
                consumed = await this.def.onClick(this.actor, this.token, event);
            } catch (err) {
                console.error(`${MODULE_ID} |`, err);
                return;
            }
            if (consumed !== false && this.def.consumes !== false) consumeFor(this);
            await this.render();
        }
    }

    /* ================================================================== */
    /*  Acciones especiales                                                */
    /* ================================================================== */

    /**
     * Páginas de reglas del compendio del Core Rulebook (wng-core).
     * Formato: "<ID del JournalEntry>.<ID de la página>[#ancla]".
     */
    const RULES = {
        charge: "FWVnJvg0Gy7IMzO7.7bbKOHV6ZpMmidxi#charge",
        fallBack: "FWVnJvg0Gy7IMzO7.7bbKOHV6ZpMmidxi#fall-back",
        allOutAttack: "FWVnJvg0Gy7IMzO7.7bbKOHV6ZpMmidxi#all-out-attack",
        running: "FWVnJvg0Gy7IMzO7.G4In0IxwP7SQC2MW#running",
        sprinting: "FWVnJvg0Gy7IMzO7.G4In0IxwP7SQC2MW#sprinting",
        holdAction: "FWVnJvg0Gy7IMzO7.JDCPwcz5O9TCg3eT#hold-action",
        fullDefence: "FWVnJvg0Gy7IMzO7.JDCPwcz5O9TCg3eT#full-defence",
        simpleActions: "FWVnJvg0Gy7IMzO7.NNsG1FpavrWozjhu#simple-actions",
        prone: "FWVnJvg0Gy7IMzO7.eusBKHM8P62pDFdj",
        cover: "FWVnJvg0Gy7IMzO7.G4In0IxwP7SQC2MW#cover",
        corruption: "r1MyebQ2kPm6XqJw.OfoDrhvyL6wXuh3l#corruption-tests",
        resolve: "r1MyebQ2kPm6XqJw.OfoDrhvyL6wXuh3l#resolve-tests",
    };

    /** Enlace @UUID a la página de reglas del compendio, o "" si no hay compendio configurado. */
    function ruleLink(ref, labelKey) {
        const pack = String(game.settings.get(MODULE_ID, "rulesPack") ?? "").trim().replace(/\.$/, "");
        if (!ref || !pack) return "";
        const [journal, page] = ref.split(".");
        return `@UUID[${pack}.JournalEntry.${journal}.JournalEntryPage.${page}]{${loc(labelKey)}}`;
    }

    async function postAction(actor, token, labelKey, textKey, icon, ref) {
        const link = ruleLink(ref, labelKey);
        await chatAction(actor, token, loc(labelKey), loc(textKey), icon, link);
    }

    const announce = (labelKey, textKey, icon, ref) => async (actor, token) => {
        await postAction(actor, token, labelKey, textKey, icon, ref);
        return true;
    };

    const conditionToggle = (id, { exclusive = [], consumeOnRemove = false, chat = null } = {}) => async (actor, token) => {
        if (!actor.hasCondition(id)) {
            for (const other of exclusive) if (actor.hasCondition(other)) await actor.removeCondition(other);
        }
        const added = await toggleCondition(actor, id);
        if (added && chat) await postAction(actor, token, chat.label, chat.text, chat.icon, chat.ref);
        return added || consumeOnRemove;
    };

    const equippedWeaponsNeedingReload = (actor) =>
        items(actor, "weapon").filter((w) => w.system.equipped && w.system.needsReload);

    async function reloadWeapon(actor) {
        const list = equippedWeaponsNeedingReload(actor);
        if (!list.length) return false;
        let weapon = list[0];
        if (list.length > 1) {
            const id = await foundry.applications.api.DialogV2.wait({
                window: { title: loc("ECHWNG.Special.Reload") },
                content: `<p>${loc("ECHWNG.Special.ReloadChoose")}</p>`,
                buttons: list.map((w) => ({ action: w.id, label: w.name })),
                rejectClose: false,
            });
            if (!id) return false;
            weapon = actor.items.get(id);
        }
        try {
            await weapon.system.reload();
            return true;
        } catch (e) {
            return false;
        }
    }

    const SPECIAL_ACTIONS = {
        [PANEL.COMBAT]: [
            {
                id: "allOutAttack", label: "ECHWNG.Special.AllOutAttack", description: "ECHWNG.Special.AllOutAttackHint",
                icon: `${WNG_EFFECT_ICONS}/all-out-attack.svg`, ref: RULES.allOutAttack,
                active: (a) => !!a.hasCondition("all-out-attack"),
                onClick: conditionToggle("all-out-attack", { chat: {
                    label: "ECHWNG.Special.AllOutAttack", text: "ECHWNG.Special.AllOutAttackChat",
                    icon: `${WNG_EFFECT_ICONS}/all-out-attack.svg`, ref: RULES.allOutAttack,
                } }),
            },
            {
                id: "fullDefence", label: "ECHWNG.Special.FullDefence", description: "ECHWNG.Special.FullDefenceHint",
                icon: `${WNG_EFFECT_ICONS}/full-defence.svg`, ref: RULES.fullDefence,
                active: (a) => !!a.hasCondition("full-defence"),
                onClick: conditionToggle("full-defence", { chat: {
                    label: "ECHWNG.Special.FullDefence", text: "ECHWNG.Special.FullDefenceChat",
                    icon: `${WNG_EFFECT_ICONS}/full-defence.svg`, ref: RULES.fullDefence,
                } }),
            },
            {
                id: "charge", label: "ECHWNG.Special.Charge", description: "ECHWNG.Special.ChargeHint",
                icon: `${ARGON_ICONS}/shield-bash.webp`, ref: RULES.charge,
                onClick: announce("ECHWNG.Special.Charge", "ECHWNG.Special.ChargeChat", `${ARGON_ICONS}/shield-bash.webp`, RULES.charge),
            },
            {
                id: "holdAction", label: "ECHWNG.Special.Hold", description: "ECHWNG.Special.HoldHint",
                icon: `${ARGON_ICONS}/duration.webp`, ref: RULES.holdAction,
                onClick: announce("ECHWNG.Special.Hold", "ECHWNG.Special.HoldChat", `${ARGON_ICONS}/duration.webp`, RULES.holdAction),
            },
        ],
        [PANEL.SIMPLE]: [
            {
                id: "reload", label: "ECHWNG.Special.Reload", description: "ECHWNG.Special.ReloadHint",
                icon: `${ARGON_ICONS}/clockwork.webp`, ref: RULES.simpleActions,
                visible: (a) => equippedWeaponsNeedingReload(a).length > 0,
                onClick: reloadWeapon,
            },
            {
                id: "ready", label: "ECHWNG.Special.Ready", description: "ECHWNG.Special.ReadyHint",
                icon: `${ARGON_ICONS}/backpack.webp`, ref: RULES.simpleActions,
                onClick: announce("ECHWNG.Special.Ready", "ECHWNG.Special.ReadyChat", `${ARGON_ICONS}/backpack.webp`, RULES.simpleActions),
            },
        ],
        [PANEL.MOVEMENT]: [
            {
                id: "run", label: "ECHWNG.Special.Run", description: "ECHWNG.Special.RunHint",
                icon: `${ARGON_ICONS}/run.webp`, ref: RULES.running,
                onClick: announce("ECHWNG.Special.Run", "ECHWNG.Special.RunChat", `${ARGON_ICONS}/run.webp`, RULES.running),
            },
            {
                id: "sprint", label: "ECHWNG.Special.Sprint", description: "ECHWNG.Special.SprintHint",
                icon: `${ARGON_ICONS}/journey.webp`, ref: RULES.sprinting,
                onClick: announce("ECHWNG.Special.Sprint", "ECHWNG.Special.SprintChat", `${ARGON_ICONS}/journey.webp`, RULES.sprinting),
            },
            {
                id: "fallBack", label: "ECHWNG.Special.FallBack", description: "ECHWNG.Special.FallBackHint",
                icon: `${ARGON_ICONS}/walking-boot.webp`, ref: RULES.fallBack,
                onClick: announce("ECHWNG.Special.FallBack", "ECHWNG.Special.FallBackChat", `${ARGON_ICONS}/walking-boot.webp`, RULES.fallBack),
            },
            {
                id: "halfCover", label: "ECHWNG.Special.HalfCover", description: "ECHWNG.Special.HalfCoverHint",
                icon: `${WNG_EFFECT_ICONS}/half-cover.svg`, consumes: false, ref: RULES.cover,
                active: (a) => !!a.hasCondition("halfCover"),
                onClick: conditionToggle("halfCover", { exclusive: ["fullCover"] }),
            },
            {
                id: "fullCover", label: "ECHWNG.Special.FullCover", description: "ECHWNG.Special.FullCoverHint",
                icon: `${WNG_EFFECT_ICONS}/full-cover.svg`, consumes: false, ref: RULES.cover,
                active: (a) => !!a.hasCondition("fullCover"),
                onClick: conditionToggle("fullCover", { exclusive: ["halfCover"] }),
            },
            {
                id: "prone", label: "ECHWNG.Special.Prone", description: "ECHWNG.Special.ProneHint",
                icon: "icons/svg/falling.svg", consumes: false, ref: RULES.prone,
                active: (a) => !!a.hasCondition("prone"),
                onClick: conditionToggle("prone"),
            },
        ],
        [PANEL.FREE]: [
            {
                id: "conviction", label: "ECHWNG.Special.Conviction",
                description: (a) => loc("ECHWNG.Special.ConvictionHint", { pool: a.system.combat?.conviction?.total ?? 0 }),
                icon: "icons/svg/holy-shield.svg", consumes: false, ref: RULES.corruption,
                onClick: async (a) => { await a.setupGenericTest("conviction"); return false; },
            },
            {
                id: "resolve", label: "ECHWNG.Special.Resolve",
                description: (a) => loc("ECHWNG.Special.ResolveHint", { pool: a.system.combat?.resolve?.total ?? 0 }),
                icon: "icons/svg/terror.svg", consumes: false, ref: RULES.resolve,
                onClick: async (a) => { await a.setupGenericTest("resolve"); return false; },
            },
        ],
    };

    function specialButtons(panelType) {
        if (!game.settings.get(MODULE_ID, "showSpecialActions")) return [];
        const color = PANEL_COLOR[panelType];
        const defs = SPECIAL_ACTIONS[panelType] ?? [];
        return splitButtons(ARGON, defs.map((d) => new WNGSpecialActionButton(d, color)));
    }

    /* ================================================================== */
    /*  Reparto de objetos por panel                                       */
    /* ================================================================== */

    function powersFor(actor, panelType) {
        const powers = items(actor, "psychicPower")
            .filter((p) => (POWER_ACTIVATION_PANEL[p.system.activation] ?? PANEL.COMBAT) === panelType)
            .sort(sortByName);
        const byDiscipline = new Map();
        for (const p of powers) {
            const key = p.system.discipline || loc("ECHWNG.Panel.OtherPowers");
            if (!byDiscipline.has(key)) byDiscipline.set(key, []);
            byDiscipline.get(key).push(p);
        }
        if (byDiscipline.size <= 1) return [{ items: powers }];
        return [...byDiscipline.entries()].sort((x, y) => x[0].localeCompare(y[0])).map(([label, list]) => ({ label, items: list }));
    }

    function abilitiesFor(actor, panelType) {
        const showAll = game.settings.get(MODULE_ID, "showAllTalents");
        const abilities = items(actor, "ability")
            .filter((i) => (ABILITY_TYPE_PANEL[i.system.abilityType ?? ""] ?? PANEL.COMBAT) === panelType);
        const groups = new Map();
        for (const ab of abilities.sort(sortByName)) {
            const key = ab.system.abilityType
                ? wngLabel("abilityTypes", ab.system.abilityType, ab.system.abilityType)
                : loc("ECHWNG.Panel.Abilities");
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(ab);
        }
        const out = [...groups.entries()].map(([label, list]) => ({ label, items: list }));

        if (panelType === PANEL.COMBAT) {
            const talents = items(actor, "talent").filter((t) => showAll || hasTest(t)).sort(sortByName);
            const mutations = items(actor, "mutation").filter(hasTest).sort(sortByName);
            if (talents.length) out.push({ label: loc("ECHWNG.Panel.Talents"), items: talents });
            if (mutations.length) out.push({ label: loc("ECHWNG.Panel.Mutations"), items: mutations });
        }
        // Un único grupo genérico se muestra plano; los tipos de amenaza (Ruina, Ira...) conservan su etiqueta.
        if (out.length === 1 && out[0].label === loc("ECHWNG.Panel.Abilities")) delete out[0].label;
        return out;
    }

    function weaponGroups(actor) {
        const weapons = items(actor, "weapon");
        const sortFn = (a, b) => (Number(!!b.system.equipped) - Number(!!a.system.equipped)) || a.name.localeCompare(b.name);
        const melee = weapons.filter((w) => w.system.isMelee).sort(sortFn);
        const ranged = weapons.filter((w) => !w.system.isMelee).sort(sortFn);
        const out = [];
        if (melee.length) out.push({ label: loc("ECHWNG.Panel.Melee"), items: melee });
        if (ranged.length) out.push({ label: loc("ECHWNG.Panel.Ranged"), items: ranged });
        return out;
    }

    /* ================================================================== */
    /*  Paneles de acción                                                  */
    /* ================================================================== */

    class WNGActionPanel extends ARGON.MAIN.ActionPanel {
        static PANEL = PANEL.COMBAT;
        static LABEL = "ECHWNG.Panel.Combat";
        static LIMITED = true;

        // Argon busca la plantilla por el nombre de la clase padre; aquí hay un nivel intermedio.
        get template() {
            return "modules/enhancedcombathud/templates/partials/ActionPanel.hbs";
        }

        get panelType() {
            return this.constructor.PANEL;
        }

        get label() {
            return this.constructor.LABEL;
        }

        get maxActions() {
            if (!this.constructor.LIMITED) return null;
            if (!game.settings.get(MODULE_ID, "trackActions")) return null;
            if (!this.actor?.inCombat || !game.combat?.started) return null;
            return 1;
        }

        get currentActions() {
            const max = this.maxActions;
            if (max === null) return null;
            return Math.max(0, max - getUsed(this.actor, this.panelType));
        }

        consumeAction() {
            if (this.maxActions === null) return;
            addUsed(this.actor, this.panelType, 1);
            this.updateActionUse();
        }

        _onNewRound(combat) {
            this.updateActionUse();
        }

        async _renderInner() {
            await super._renderInner();
            this.element.classList.add(`ech-wng-panel-${this.panelType}`);
            const pips = this.element.querySelector(".actions-uses-container");
            if (pips) {
                pips.dataset.tooltip = loc("ECHWNG.Panel.PipsHint");
                pips.oncontextmenu = (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    addUsed(this.actor, this.panelType, -1);
                    this.updateActionUse();
                };
            }
        }

        _itemPanels() {
            return [];
        }

        async _getButtons() {
            const color = PANEL_COLOR[this.panelType];
            const buttons = [
                ...this._weaponButtons(color),
                ...this._itemPanels(color),
                ...specialButtons(this.panelType),
            ];
            return buttons.filter((b) => b.hasContents === undefined || b.hasContents);
        }

        _weaponButtons(color) {
            return [];
        }

        _powerButton(color) {
            return new WNGButtonPanelButton({
                id: `powers-${this.panelType}`, label: "ECHWNG.Panel.Powers", color,
                icon: `${ARGON_ICONS}/bolt-spell-cast.webp`,
                groups: powersFor(this.actor, this.panelType),
            });
        }

        _abilityButton(color) {
            return new WNGButtonPanelButton({
                id: `abilities-${this.panelType}`, label: "ECHWNG.Panel.AbilitiesTalents", color,
                icon: `${ARGON_ICONS}/mighty-force.webp`,
                groups: abilitiesFor(this.actor, this.panelType),
            });
        }
    }

    class WNGCombatPanel extends WNGActionPanel {
        static PANEL = PANEL.COMBAT;
        static LABEL = "ECHWNG.Panel.Combat";

        _weaponButtons(color) {
            return [
                new WNGItemButton({ item: null, isWeaponSet: true, isPrimary: true, color }),
                new WNGItemButton({ item: null, isWeaponSet: true, isPrimary: false, color }),
                new WNGButtonPanelButton({
                    id: "weapons", label: "ECHWNG.Panel.Weapons", color,
                    icon: `${ARGON_ICONS}/crossed-swords.webp`,
                    groups: weaponGroups(this.actor),
                }),
            ];
        }

        _itemPanels(color) {
            return [this._powerButton(color), this._abilityButton(color)];
        }
    }

    class WNGSimplePanel extends WNGActionPanel {
        static PANEL = PANEL.SIMPLE;
        static LABEL = "ECHWNG.Panel.Simple";

        _itemPanels(color) {
            const gear = items(this.actor, "gear").filter(hasTest).sort(sortByName);
            return [
                this._powerButton(color),
                new WNGButtonPanelButton({
                    id: "gear", label: "ECHWNG.Panel.Gear", color,
                    icon: `${ARGON_ICONS}/drink-me.webp`,
                    groups: [{ items: gear }],
                }),
            ];
        }
    }

    class WNGMovementPanel extends WNGActionPanel {
        static PANEL = PANEL.MOVEMENT;
        static LABEL = "ECHWNG.Panel.Movement";

        _itemPanels(color) {
            return [this._powerButton(color)];
        }
    }

    class WNGFreePanel extends WNGActionPanel {
        static PANEL = PANEL.FREE;
        static LABEL = "ECHWNG.Panel.Free";
        static LIMITED = false;

        _itemPanels(color) {
            return [this._powerButton(color), this._abilityButton(color)];
        }
    }

    /* ================================================================== */
    /*  Fin de turno (iniciativa alterna de W&G)                           */
    /* ================================================================== */

    class WNGEndTurnButton extends ARGON.MAIN.BUTTONS.ActionButton {
        get visible() {
            const combat = game.combat;
            if (!combat?.started || !this.actor) return false;
            const combatant = getCombatant(this.actor, this.token);
            if (!combatant) return false;
            if (usesAlternatingInitiative()) return !!combatant.isCurrent;
            return combat.combatant?.id === combatant.id;
        }

        get colorScheme() {
            return 4;
        }

        get label() {
            return "ECHWNG.Panel.EndTurn";
        }

        get icon() {
            return `${ARGON_ICONS}/duration.webp`;
        }

        async _onLeftClick() {
            const combat = game.combat;
            const combatant = getCombatant(this.actor, this.token);
            if (!combat || !combatant) return;
            if (usesAlternatingInitiative()) return combat.activate(combatant.id);
            return combat.nextTurn();
        }
    }

    // Hereda del prefabricado para que el núcleo de Argon lo refresque en cada updateCombat.
    class WNGPassTurnPanel extends ARGON.PREFAB.PassTurnPanel {
        get template() {
            return "modules/enhancedcombathud/templates/partials/ActionPanel.hbs";
        }

        get isWNGPassPanel() {
            return true;
        }

        get label() {
            return "ECHWNG.Panel.Turn";
        }

        async _getButtons() {
            return [new WNGEndTurnButton()];
        }
    }

    /* ================================================================== */
    /*  Movimiento y conjuntos de armas                                    */
    /* ================================================================== */

    class WNGMovementHud extends ARGON.MovementHud {
        get movementMax() {
            const c = this.actor?.system?.combat;
            if (!c) return 1;
            const speed = (this.movementMode === "fly" && c.fly) ? c.fly : c.speed;
            const distance = canvas.scene?.dimensions?.distance || 1;
            return Math.max(1, Math.round((Number(speed) || 0) / distance));
        }
    }

    class WNGWeaponSets extends ARGON.WeaponSets {
        async getDefaultSets() {
            const weapons = items(this.actor, "weapon");
            const equipped = weapons.filter((w) => w.system.equipped);
            const pool = equipped.length ? equipped : weapons;
            const uuid = (i) => pool[i]?.uuid ?? null;
            return {
                1: { primary: uuid(0), secondary: uuid(1) },
                2: { primary: uuid(2), secondary: uuid(3) },
                3: { primary: uuid(4), secondary: uuid(5) },
            };
        }

        async _onClick(event) {
            this._userSwitch = true;
            return super._onClick(event);
        }

        /** Sólo cambia el equipo cuando el usuario elige un conjunto (no al pintar el HUD). */
        async _onSetChange({ sets, active }) {
            if (!this._userSwitch) return;
            this._userSwitch = false;
            if (!game.settings.get(MODULE_ID, "switchEquip")) return;
            const actor = this.actor;
            const owned = (i) => i && i.parent === actor && i.type === "weapon";
            const activeItems = Object.values(sets[active] ?? {}).filter(owned);
            const others = Object.values(sets)
                .flatMap((s) => Object.values(s))
                .filter(owned)
                .filter((i) => !activeItems.includes(i));
            const updates = [];
            for (const i of activeItems) if (!i.system.equipped) updates.push({ _id: i.id, "system.equipped": true });
            for (const i of new Set(others)) if (i.system.equipped) updates.push({ _id: i.id, "system.equipped": false });
            if (updates.length) await actor.updateEmbeddedDocuments("Item", updates);
        }
    }

    /* ================================================================== */
    /*  Registro                                                           */
    /* ================================================================== */

    const mainPanels = [WNGCombatPanel, WNGSimplePanel, WNGMovementPanel, WNGFreePanel];
    if (game.settings.get(MODULE_ID, "macroPanel")) mainPanels.push(ARGON.PREFAB.MacroPanel);
    mainPanels.push(WNGPassTurnPanel);

    CoreHUD.definePortraitPanel(WNGPortraitPanel);
    CoreHUD.defineDrawerPanel(WNGDrawerPanel);
    CoreHUD.defineMainPanels(mainPanels);
    CoreHUD.defineMovementHud(WNGMovementHud);
    CoreHUD.defineWeaponSets(WNGWeaponSets);
    CoreHUD.defineSupportedActorTypes(["agent", "threat"]);
}
