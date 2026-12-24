-- Modificateurs de départ d'un personnage et d'un ennemi (Modules/CalcSetup.lua) et constantes de calcul de PoB.
-- Sortie (arg[2]) : { joueur = [mods], ennemi = [mods], conditions, misc, personnage, jeu, monstres = { niveau → valeur } }
local ENTREE, SORTIE = arg[1], arg[2]
local ICI = arg[3]
dofile("HeadlessWrapper.lua")
local commun = dofile(ICI .. "/commun.lua")
newBuild()
build.configTab.input.enemyIsBoss = "None"
build.configTab:BuildModList()
local env = build.calcsTab.calcs.initEnv(build, "MAIN")

local function mods(db)
	local out = {}
	local noms = {}
	for n in pairs(db.mods) do noms[#noms + 1] = n end
	table.sort(noms)
	for _, n in ipairs(noms) do
		for _, m in ipairs(db.mods[n]) do
			local x = commun.nettoyer(m)
			if x then out[#out + 1] = x end
		end
	end
	if db.parent then for _, m in ipairs(mods(db.parent)) do out[#out + 1] = m end end
	return commun.liste(out)
end
local function nombres(t)
	local out = {}
	for k, v in pairs(t) do if type(v) == "number" and v == v and math.abs(v) < 1e300 then out[tostring(k)] = v end end
	return commun.objet(out)
end
local function niveaux(t)
	local out = {}
	for i = 1, 100 do out[i] = t[i] or t[#t] end
	return commun.liste(out)
end
commun.ecrire(SORTIE, {
	joueur = mods(env.modDB),
	ennemi = mods(env.enemyDB),
	niveau = build.characterLevel,
	classe = build.spec.curClassName,
	conditions = commun.nettoyer(env.modDB.conditions),
	misc = nombres(data.misc),
	personnage = nombres(data.characterConstants),
	-- Touche critique d'un monstre ordinaire (Data/Misc.lua, ConfigOptions.lua)
	critiqueMonstre = { chance = 5, degats = data.monsterConstants["base_critical_hit_damage_bonus"] },
	jeu = nombres(data.gameConstants),
	-- altérations : types de dégâts qui les causent, valeurs par défaut de l'Électrocution et du Refroidissement
	alterations = commun.nettoyer(data.defaultAilmentDamageTypes),
	accumulations = commun.nettoyer(data.buildupTypes),
	sansDegats = commun.nettoyer({ Chill = data.nonDamagingAilment.Chill, Shock = data.nonDamagingAilment.Shock }),
	vieTotems = nombres(data.totemLifeMult),
	-- valeurs propres aux Créatures (Modules/CalcPerform.lua, initMinionModDB)
	creature = {
		critique = data.monsterConstants["base_critical_hit_damage_bonus"] + data.playerMinionIntrinsicStats["base_critical_hit_damage_bonus"],
		etourdissementPhysique = data.monsterConstants["physical_hit_damage_stun_multiplier_+%_final_from_ot"],
		etourdissementMelee = data.monsterConstants["melee_hit_damage_stun_multiplier_+%_final_from_ot"],
		mods = (function()
			local db = new("ModDB"):ModDB()
			build.calcsTab.calcs.initModDB(env, db)
			return mods(db)
		end)(),
	},
	-- défenses d'un Boss final, en % de celles d'un monstre de son niveau (moyenne des Boss de Data/Bosses.lua)
	bossFinal = { armure = data.bossStats.PinnacleArmourMean, evasion = data.bossStats.PinnacleEvasionMean },
	monstres = {
		precision = niveaux(data.monsterAccuracyTable),
		evasion = niveaux(data.monsterEvasionTable),
		armure = niveaux(data.monsterArmourTable),
		degats = niveaux(data.monsterDamageTable),
		vie = niveaux(data.monsterLifeTable),
		seuilAlteration = niveaux(data.monsterAilmentThresholdTable),
		seuilAccumulation = niveaux(data.monsterPoiseThresholdTable),
		vieAllie = niveaux(data.monsterAllyLifeTable),
		degatsAllie = niveaux(data.monsterAllyDamageTable),
	},
})
