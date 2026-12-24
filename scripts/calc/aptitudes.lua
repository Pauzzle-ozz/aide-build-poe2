-- Aptitudes et soutiens de Path of Building, pour le calcul des dégâts (data/calc/aptitudes.json).
-- Entrée (arg[1]) : {} — Sortie (arg[2]) : { types, gemmes, effets, carte, attaquesDeBase, brume }
--   effets[id] : un effet donné par une gemme, un objet ou un passif. Ses valeurs par niveau sont rangées en colonnes : un
--     nombre quand il ne change pas, sinon une liste alignée sur « niveaux » (nombre de niveaux 1…n, ou liste).
--   carte[stat] : ce qu'une statistique du jeu fait dans le calcul (modificateurs à fabriquer avec sa valeur).
-- Les statistiques sans effet sur le calcul (animation, affichage…) ne sont pas gardées.
local ENTREE, SORTIE = arg[1], arg[2]
local ICI = arg[3]
dofile("HeadlessWrapper.lua")
local commun = dofile(ICI .. "/commun.lua")

local function liste(t) return commun.liste(t) end
local function objet(t) return commun.objet(t) end
local function cles(t)
	local out = {}
	for k in pairs(t) do out[#out + 1] = k end
	table.sort(out, function(a, b) return tostring(a) < tostring(b) end)
	return out
end

-- Écriture courte d'un modificateur : { n, t, v, f, k, g } (voir src/core/calc/mods.mjs) ; v absent = valeur de la statistique
local function court(m)
	local out = { n = m.name, t = m.type }
	if type(m.value) == "table" then
		local v = {}
		for k, x in pairs(m.value) do
			if k == "mod" then v.mod = court(x) else v[k] = commun.nettoyer(x) end
		end
		out.v = objet(v)
	elseif m.value ~= nil then out.v = m.value end
	if m.flags and m.flags ~= 0 then out.f = m.flags end
	if m.keywordFlags and m.keywordFlags ~= 0 then out.k = m.keywordFlags end
	local g = {}
	for _, tag in ipairs(m) do g[#g + 1] = commun.nettoyer(tag) end
	if #g > 0 then out.g = liste(g) end
	return objet(out)
end
local function modsCourts(l)
	local out = {}
	for _, m in ipairs(l or {}) do out[#out + 1] = court(m) end
	return #out > 0 and liste(out) or nil
end
-- duDrapeau : autre table où PoB lit les drapeaux de la statistique (celle de l'aptitude entière, et non de sa partie)
local function entree(map, duDrapeau)
	duDrapeau = duDrapeau or map
	local out = { mult = map.mult, div = map.div, base = map.base, v = map.value, drapeau = duDrapeau.skillFlag, alteration = duDrapeau.fakeHitAilment, echelle = map.scalar }
	local m = {}
	for _, x in ipairs(map) do
		if x.name then m[#m + 1] = court(x)
		else
			local g = {}
			for _, y in ipairs(x) do g[#g + 1] = court(y) end
			m[#m + 1] = objet({ groupe = liste(g), mult = x.mult, div = x.div, base = x.base, v = x.value, echelle = x.scalar })
		end
	end
	if #m == 0 and not out.drapeau and not out.alteration then return nil end
	out.m = liste(m)
	return objet(out)
end
-- Écriture stable d'une valeur, pour comparer deux entrées
local function texte(v)
	if type(v) ~= "table" then return tostring(v) end
	local t = {}
	for _, k in ipairs(cles(v)) do t[#t + 1] = tostring(k) .. "=" .. texte(v[k]) end
	return "{" .. table.concat(t, ",") .. "}"
end

local carte, partagees = {}, {}
local function carteCommune(stat)
	if partagees[stat] == nil then
		local map = rawget(data.skillStatMap, stat)
		local e = map and entree(map) or false
		partagees[stat] = { e = e, t = e and texte(e) or "" }
	end
	return partagees[stat]
end

local function colonne(valeurs, n)
	local egales = true
	for i = 2, n do if valeurs[i] ~= valeurs[1] then egales = false end end
	if egales then return valeurs[1] end
	for i = 1, n do if valeurs[i] == nil then valeurs[i] = false end end
	return liste(valeurs)
end
-- Colonnes des champs nommés d'une liste de niveaux (critChance, baseMultiplier, cooldown…)
local function champs(niveaux, ordre)
	local noms = {}
	for _, l in ipairs(ordre) do
		for k, v in pairs(niveaux[l] or {}) do
			if type(k) == "string" and type(v) == "number" and k ~= "actorLevel" then noms[k] = true end
		end
	end
	local out = {}
	for _, k in ipairs(cles(noms)) do
		local col = {}
		for i, l in ipairs(ordre) do col[i] = (niveaux[l] or {})[k] end
		out[k] = colonne(col, #ordre)
	end
	return next(out) and objet(out) or nil
end

local function drapeaux(t)
	local out = {}
	for _, k in ipairs(cles(t or {})) do if t[k] ~= nil then out[k] = t[k] end end
	return next(out) and objet(out) or nil
end
local function typesListe(t)
	local out = {}
	for k, v in pairs(t or {}) do if v then out[#out + 1] = k end end
	table.sort(out)
	return #out > 0 and liste(out) or nil
end
local function suite(t)
	local out = {}
	for _, v in ipairs(t or {}) do out[#out + 1] = v end
	return #out > 0 and liste(out) or nil
end

-- deCreature : une aptitude de Créature à moins de 5 niveaux inflige des dégâts selon le niveau de la Créature, pas selon le sien
local function jeu(effet, set, ordre, deCreature)
	local valeurs, noms = {}, {}
	local selonActeur = deCreature and #set.levels < 5
	local efficaces
	local function ajouter(stat, i, v)
		if not valeurs[stat] then valeurs[stat] = {} noms[#noms + 1] = stat end
		valeurs[stat][i] = (valeurs[stat][i] or 0) + v
	end
	for i, l in ipairs(ordre) do
		-- mêmes valeurs que calcLib.buildSkillInstanceStats, sans la Qualité
		local n = set.levels[l] or set.levels[1] or {}
		local efficacite
		for index, stat in ipairs(set.stats or {}) do
			local v = n[index] or 1
			local mode = n.statInterpolation and n.statInterpolation[index]
			if mode == 3 and selonActeur then
				efficaces = efficaces or {}
				efficaces[stat] = efficaces[stat] or {}
				efficaces[stat][i] = n[index]
				v = 0
			elseif mode == 3 then
				efficacite = efficacite or data.gameConstants["SkillDamageBaseEffectiveness"] * (set.baseEffectiveness or 1)
					* (1 + (set.incrementalEffectiveness or 0) * (n.actorLevel - 1)) * (1 + (set.damageIncrementalEffectiveness or 0)) ^ (n.actorLevel - 1)
				v = round(efficacite * n[index])
			else assert(mode ~= 2, effet.id .. " : interpolation linéaire non prévue") end
			ajouter(stat, i, v)
		end
		for _, c in ipairs(set.constantStats or {}) do ajouter(c[1], i, c[2] or 0) end
	end
	local stats, locales = {}, {}
	local function garder(stat, col)
		local map, duDrapeau = set.statMap[stat], effet.statMap and effet.statMap[stat]
		local e = (map or duDrapeau) and entree(map or {}, duDrapeau)
		if e then
			local commune = carteCommune(stat)
			if commune.e and commune.t == texte(e) then carte[stat] = commune.e else locales[stat] = e end
			if col ~= nil then stats[#stats + 1] = liste({ stat, col }) end
		end
	end
	for _, stat in ipairs(noms) do garder(stat, colonne(valeurs[stat], #ordre)) end
	for _, l in ipairs({ effet.qualityStats or {}, effet.altQualityStats or {} }) do for _, q in ipairs(l) do garder(q[1]) end end
	return objet({
		nom = set.label, drapeaux = drapeaux(set.baseFlags), mods = modsCourts(set.baseMods),
		stats = #stats > 0 and liste(stats) or nil, carte = next(locales) and objet(locales) or nil,
		niveaux = champs(set.levels or {}, ordre),
		selonActeur = efficaces and (function()
			local col = {}
			for stat, c in pairs(efficaces) do col[stat] = colonne(c, #ordre) end
			return objet({ base = data.gameConstants["SkillDamageBaseEffectiveness"] * (set.baseEffectiveness or 1), plus = set.incrementalEffectiveness or 0, puissance = set.damageIncrementalEffectiveness or 0, stats = objet(col) })
		end)() or nil,
	})
end

local function convertir(effet, deCreature)
	local ordre = {}
	for l in pairs(effet.levels or {}) do if type(l) == "number" then ordre[#ordre + 1] = l end end
	table.sort(ordre)
	local suivis = ordre[1] == 1 and ordre[#ordre] == #ordre
	local jeux = {}
	for _, s in ipairs(effet.statSets) do jeux[#jeux + 1] = jeu(effet, s, ordre, deCreature) end
	local function deQualite(l)
		local out = {}
		for _, q in ipairs(l or {}) do
			for _, s in ipairs(effet.statSets) do
				if s.statMap[q[1]] then out[#out + 1] = liste({ q[1], q[2] }) break end
			end
		end
		return #out > 0 and liste(out) or nil
	end
	-- coûts par niveau
	local couts, noms = {}, {}
	for _, l in ipairs(ordre) do for k in pairs(effet.levels[l].cost or {}) do noms[k] = true end end
	for k in pairs(noms) do
		local col = {}
		for i, l in ipairs(ordre) do col[i] = (effet.levels[l].cost or {})[k] or 0 end
		couts[k] = colonne(col, #ordre)
	end
	return objet({
		nom = effet.name, base = effet.baseTypeName ~= effet.name and effet.baseTypeName or nil, couleur = effet.color, types = typesListe(effet.skillTypes), typesCreature = typesListe(effet.minionSkillTypes),
		temps = effet.castTime, armes = effet.weaponTypes and liste((function()
			local out = {}
			for k, v in pairs(effet.weaponTypes) do if v then out[#out + 1] = k end end
			table.sort(out)
			return out
		end)()) or nil,
		soutien = effet.support or nil, cache = effet.hidden or nil, cacheListe = effet.hideFromSideBar or nil, deObjet = effet.fromItem or nil, deArbre = effet.fromTree or nil,
		exige = suite(effet.requireSkillTypes), exclut = suite(effet.excludeSkillTypes), ajoute = suite(effet.addSkillTypes), ajouteDrapeaux = drapeaux(effet.addFlags),
		-- Créatures appelées (ids de « creatures ») ; celles que le joueur choisit lui-même (Spectres, Compagnons) n'y sont pas
		listeCreatures = suite(effet.minionList), ajouteCreatures = suite(effet.addMinionList), equipementCreature = effet.minionHasItemSet or nil,
		totem = effet.skillTotemId,
		sansTypesCreature = effet.ignoreMinionTypes or nil, gemmesSeulement = effet.supportGemsOnly or nil, nonSoutenable = effet.cannotBeSupported or nil,
		declencheur = effet.isTrigger or nil, familles = suite(effet.gemFamily), versionPlus = effet.plusVersionOf, contexte = effet.supportContext,
		effetGlobal = effet.hasGlobalEffect or nil, creatures = (effet.minionList and true) or nil,
		-- ces aptitudes ont un calcul à elles dans PoB (preDamageFunc) : il est refait dans src/core/calc/aptitudes-propres.mjs
		propre = effet.preDamageFunc and true or nil,
		niveaux = suivis and #ordre or liste(ordre), parNiveau = champs(effet.levels or {}, ordre), couts = next(couts) and objet(couts) or nil,
		qualite = deQualite(effet.qualityStats), qualiteAutre = deQualite(effet.altQualityStats), jeux = liste(jeux),
	})
end

local effets, gemmes = {}, {}
local function garderEffet(e, deCreature) if e and e.statSets and not effets[e.id] then effets[e.id] = convertir(e, deCreature) end end
for _, id in ipairs(cles(data.gems)) do
	local g = data.gems[id]
	local l = {}
	for _, e in ipairs(g.grantedEffectList) do
		l[#l + 1] = e.id
		garderEffet(e)
	end
	gemmes[id] = objet({ effets = liste(l), principal = g.grantedEffect.id, max = g.naturalMaxLevel })
end
for _, id in ipairs(cles(data.skills)) do
	local e = data.skills[id]
	if e.fromItem or e.fromTree then garderEffet(e) end
end
garderEffet(data.skills.MeleeUnarmedPlayer)

-- Créatures appelées par ces aptitudes, et ce qu'elles savent faire
local creatures = {}
-- savoirs qu'un soutien ou un objet donne aux Créatures (« ExtraMinionSkill »)
for _, id in ipairs({ "MinionInstability", "InfernalLegion", "ReplicaSiegebreakerBurningGround", "SiegebreakerCausticGround" }) do
	if data.skills[id] then
		garderEffet(data.skills[id], true)
		effets[id].deCreature = true
	end
end
local function decrireCreature(d)
	local savoirs = {}
	for _, s in ipairs(d.skillList) do
		if data.skills[s] then
			savoirs[#savoirs + 1] = s
			garderEffet(data.skills[s], true)
			effets[s].deCreature = true
		end
	end
	return objet({
		nom = d.name, vie = d.life, degats = d.damage, ecart = d.damageSpread, temps = d.attackTime, critique = d.critChance, arme = d.weaponType1, portee = d.attackRange,
		fixe = d.baseDamageIgnoresAttackSpeed or nil, correction = d.damageFixup, limite = d.limit, bouclier = d.energyShield, armure = d.armour, evasion = d.evasion, hostile = d.hostile or nil,
		resistances = liste({ d.fireResist, d.coldResist, d.lightningResist, d.chaosResist }), savoirs = liste(savoirs), mods = modsCourts(d.modList),
	})
end
local function garderCreature(id)
	if data.minions[id] and not creatures[id] then creatures[id] = decrireCreature(data.minions[id]) end
end
for _, id in ipairs(cles(effets)) do
	local e = data.skills[id]
	for _, l in ipairs({ e and e.minionList or {}, e and e.addMinionList or {} }) do for _, m in ipairs(l) do garderCreature(m) end end
end

-- Monstres qu'on peut choisir pour un Spectre ou un Compagnon : à part, avec les seules aptitudes et statistiques qu'ils sont les
-- premiers à demander (data/calc/monstres.json, chargé quand un build en a besoin)
local deja, dejaCarte, monstres = {}, {}, {}
for id in pairs(effets) do deja[id] = true end
for stat in pairs(carte) do dejaCarte[stat] = true end
for _, id in ipairs(cles(data.spectres)) do
	local d = data.minions[id]
	local m = decrireCreature(d)
	m.monstre = true
	m.categorie, m.esprit, m.espritCompagnon, m.lieux = d.monsterCategory, d.spectreReservation, d.companionReservation, suite(d.spawnLocation)
	m.resistancesCompagnon = liste({ d.companionFireResist, d.companionColdResist, d.companionLightningResist, d.companionChaosResist })
	m.conseille = d.extraFlags and ((d.extraFlags.recommendedSpectre and 1 or 0) + (d.extraFlags.recommendedBeast and 2 or 0)) or nil
	monstres[id] = m
end
local effetsMonstres, carteMonstres = {}, {}
for id, e in pairs(effets) do if not deja[id] then effetsMonstres[id] = e; effets[id] = nil end end
for stat, e in pairs(carte) do if not dejaCarte[stat] then carteMonstres[stat] = e; carte[stat] = nil end end
newBuild()

-- Attaque de base de chaque paire d'armes : id de gemme
local base = {}
for main, seconde in pairs(data.characterMeleeSkills) do
	base[main] = {}
	for off, gems in pairs(seconde) do
		local l = {}
		for _, g in ipairs(gems) do if g then l[#l + 1] = g.id end end
		base[main][off] = liste(l)
	end
	objet(base[main])
end

-- Bases dont les aptitudes conférées ne réservent rien
local sansReservation = {}
for id, b in pairs(data.itemBases) do if b.grantedSkillsHaveNoReservation then sansReservation[#sansReservation + 1] = b.id or id end end
table.sort(sansReservation)

local paume = {}
for i, p in ipairs(data.hollowPalmAddedPhys or {}) do paume[i] = liste({ p[1], p[2] }) end
commun.ecrire(SORTIE, objet({
	types = objet(SkillType), gemmes = objet(gemmes), effets = objet(effets), carte = objet(carte), attaquesDeBase = objet(base), paume = liste(paume),
	critInevitable = data.inevitableCritDamageBonusPerReroll,
	sansReservation = liste(sansReservation),
	mainsNues = (function()
		local out = {}
		for numero, a in pairs(data.unarmedWeaponData) do
			local classe = build.spec.tree.classes[numero]
			if classe then out[classe.name] = commun.nettoyer(a) end
		end
		return objet(out)
	end)(),
	niveauxCreatures = liste(data.minionLevelTable), creatures = objet(creatures),
	correctionMonstre = data.misc.SpectreBeastDamageFixup,
	monstres = objet({ creatures = objet(monstres), effets = objet(effetsMonstres), carte = objet(carteMonstres) }),
}))
