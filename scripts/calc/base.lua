-- Modificateurs de départ d'un personnage et d'un ennemi (Modules/CalcSetup.lua) et constantes de calcul de PoB.
-- Sortie (arg[2]) : { joueur = [mods], ennemi = [mods], conditions, misc, personnage, jeu, monstres = { niveau → valeur } }
local ENTREE, SORTIE = arg[1], arg[2]
local ICI = arg[3]
dofile("HeadlessWrapper.lua")
local commun = dofile(ICI .. "/commun.lua")
newBuild()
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
	jeu = nombres(data.gameConstants),
	monstres = {
		precision = niveaux(data.monsterAccuracyTable),
		evasion = niveaux(data.monsterEvasionTable),
		armure = niveaux(data.monsterArmourTable),
		degats = niveaux(data.monsterDamageTable),
		vie = niveaux(data.monsterLifeTable),
	},
})
