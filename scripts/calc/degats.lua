-- Dégâts d'une aptitude dans Path of Building : résultats de référence de test/calcul-degats.test.mjs.
-- Entrée (arg[1]) : { stats = [noms], detail = bool, builds = [{ id, xml, penalite, ensemble, groupe, effet, jeu, config }] }
--   config : réglages de l'onglet Configuration { nom = valeur } (l'ennemi et l'état du combat)
--   groupe : numéro du groupe de gemmes ; effet : id de l'aptitude à calculer ; jeu : numéro de sa partie (1 par défaut)
--   creature, savoir : pour une aptitude qui appelle des Créatures, laquelle et le numéro de son aptitude à calculer
-- Sortie (arg[2]) : { [id] = { aptitude, partie, drapeaux, stats, principale = stats, secondaire = stats, creature = stats, mods? } } ou { absente = raison }
local ENTREE, SORTIE = arg[1], arg[2]
local ICI = arg[3]
dofile("HeadlessWrapper.lua")
local commun = dofile(ICI .. "/commun.lua")
local entree = commun.lire(ENTREE)

local function recalculer()
	build.buildFlag = true
	runCallback("OnFrame")
end
local function garder(o)
	local out = {}
	for _, n in ipairs(entree.stats) do
		local v = o and o[n]
		if type(v) == "number" and v == v and math.abs(v) < 1e300 then out[n] = v
		elseif type(v) == "boolean" then out[n] = v end
	end
	return commun.objet(out)
end

local out = {}
for _, b in ipairs(entree.builds) do
	loadBuildFromXML(b.xml, b.id)
	runCallback("OnFrame")
	build.configTab.input.enemyIsBoss = "None"
	build.configTab.input.resistancePenalty = b.penalite
	for k, v in pairs(b.config or {}) do build.configTab.input[k] = v end
	build.configTab:BuildModList()
	local groupes = build.skillsTab.socketGroupList
	build.mainSocketGroup = b.groupe
	recalculer()
	local groupe = groupes[b.groupe]
	local choix
	for i, a in ipairs(groupe and groupe.displaySkillList or {}) do
		if not choix and a.activeEffect.grantedEffect.id == b.effet then
			choix = i
			if (b.jeu or 1) ~= 1 then
				local inst = a.activeEffect.srcInstance
				inst.statSet = inst.statSet or {}
				inst.statSet[b.effet] = b.jeu
			end
			if b.creature then
				a.activeEffect.srcInstance.skillMinion = b.creature
				a.activeEffect.srcInstance.skillMinionSkill = b.savoir
			end
		end
	end
	if not choix then out[b.id] = { absente = "effet introuvable" }
	else
		groupe.mainActiveSkill = choix
		recalculer()
		local env = build.calcsTab.mainEnv
		local a = env.player.mainSkill
		local o = env.player.output
		if a.activeEffect.grantedEffect.id ~= b.effet then out[b.id] = { absente = "autre aptitude : " .. a.activeEffect.grantedEffect.id }
		elseif env.weaponSet ~= (b.ensemble or 1) then out[b.id] = { absente = "autre ensemble" }
		else
			local drapeaux = a.activeEffect.statSet.skillFlags
			local f = {}
			for k, v in pairs(drapeaux) do if v then f[#f + 1] = k end end
			table.sort(f)
			local r = {
				aptitude = b.effet, niveau = a.activeEffect.level, qualite = a.activeEffect.quality, ennemi = env.enemyLevel, impossible = drapeaux.disable and (a.disableReason or true) or nil,
				partie = a.activeEffect.statSet.statSet and a.activeEffect.statSet.statSet.label or nil, drapeaux = commun.liste(f),
				stats = garder(o), principale = o.MainHand and next(o.MainHand) and garder(o.MainHand) or nil, secondaire = o.OffHand and next(o.OffHand) and garder(o.OffHand) or nil,
			}
			if b.creature and env.minion then
				local c = garder(env.minion.output)
				c.savoir = env.minion.mainSkill.activeEffect.grantedEffect.id
				c.id = env.minion.type
				c.niveau = env.minion.level
				c.limite = o.ActiveMinionLimit
				c.parUtilisation = o.SummonedMinionsPerCast
				r.creature = c
			end
			if entree.detail then
				-- tous les modificateurs, pour chercher la cause d'un écart
				local mods = {}
				local function ajouter(ou, m)
					local valeur = m.value
					if type(valeur) == "table" then valeur = valeur.key and (tostring(valeur.key) .. "=" .. tostring(valeur.value)) or valeur.mod and (valeur.mod.name .. "=" .. tostring(valeur.mod.value)) or "table" end
					mods[#mods + 1] = commun.objet({ ou = ou, n = m.name, t = m.type, v = valeur, f = m.flags or 0, k = m.keywordFlags or 0, source = tostring(m.source), g = m[1] and (tostring(m[1].type) .. ":" .. tostring(m[1].var or m[1].effectType)) or nil })
				end
				local l = a.skillModList
				while l and not l.mods do
					for _, m in ipairs(l) do ajouter("aptitude", m) end
					l = l.parent
				end
				if env.minion then
					for _, m in ipairs(env.minion.mainSkill.skillModList) do ajouter("savoir", m) end
					r.statsCreature = {}
					for k, v in pairs(env.minion.output) do if type(v) == "number" and v == v and math.abs(v) < 1e300 then r.statsCreature[k] = v end end
					commun.objet(r.statsCreature)
				end
				for ou, db in pairs({ ennemi = env.enemyDB, joueur = env.modDB, creature = env.minion and env.minion.modDB or nil }) do
					while db do
						for nom, l in pairs(db.mods) do if type(nom) == "string" then for _, m in ipairs(l) do ajouter(ou, m) end end end
						db = db.parent
					end
				end
				r.mods = commun.liste(mods)
				local d = {}
				for k, v in pairs(a.skillData) do if type(v) ~= "table" then d[k] = v end end
				r.donnees = commun.objet(d)
				r.conditions = commun.objet({})
				for nom, db in pairs({ joueur = env.modDB, ennemi = env.enemyDB }) do
					local c = {}
					for k, v in pairs(db.conditions) do if v == true then c[#c + 1] = k end end
					table.sort(c)
					r.conditions[nom] = commun.liste(c)
				end
				r.multiplicateurs = commun.objet(commun.nettoyer(env.modDB.multipliers))
				r.joueur = {}
				for k, v in pairs(o) do if type(v) == "number" and v == v and math.abs(v) < 1e300 then r.joueur[k] = v end end
				commun.objet(r.joueur)
				local so = {}
				for _, e in ipairs(a.effectList or {}) do if e.grantedEffect.support then so[#so + 1] = e.grantedEffect.id .. " " .. tostring(e.level) end end
				r.soutiens = commun.liste(so)
			end
			out[b.id] = r
		end
	end
	if out[b.id].absente then commun.objet(out[b.id]) end
end
commun.ecrire(SORTIE, commun.objet(out))
