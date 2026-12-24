-- Calcule des builds dans Path of Building : résultats de référence du banc de comparaison.
-- Entrée (arg[1]) : { stats = [noms], survie = [noms], ennemis = { genre = nom PoB }, builds = [{ id, xml, penalite, ensemble }] }
-- Sortie (arg[2]) : { [id] = { niveau, passifs, ennemi = niveau, conditions = [noms], stats = { nom = valeur }, objets = { emplacement = défenses },
--   survie = { genre = { ennemi = niveau, stats = { nom = valeur } } } (contre chaque genre d'ennemi),
--   sommes = { "nom|type|drapeaux|mots-clés|origine" = { somme, nombre } } } }
local ENTREE, SORTIE = arg[1], arg[2]
local ICI = arg[3]
dofile("HeadlessWrapper.lua")
local commun = dofile(ICI .. "/commun.lua")
local entree = commun.lire(ENTREE)

local out = {}
for _, b in ipairs(entree.builds) do
	loadBuildFromXML(b.xml, b.id)
	runCallback("OnFrame")
	-- ennemi ordinaire du niveau du personnage, pénalité de Résistances de sa zone
	build.configTab.input.enemyIsBoss = "None"
	build.configTab.input.resistancePenalty = b.penalite
	build.configTab:BuildModList()
	build.buildFlag = true
	runCallback("OnFrame")
	-- PoB tient l'Ensemble d'armes de son aptitude principale : en prendre une de l'ensemble demandé, ou une place vide
	-- (une Baguette sans aptitude n'en a pas)
	if build.calcsTab.mainEnv.weaponSet ~= b.ensemble then
		local groupes = build.skillsTab.socketGroupList
		local choix
		for i, groupe in ipairs(groupes) do
			if not choix and build.skillsTab:GetSocketGroupWeaponSet(groupe) == b.ensemble then choix = i end
		end
		if not choix then
			groupes[#groupes + 1] = { label = "", enabled = true, gemList = {}, set1 = true, set2 = true, set3 = true }
			choix = #groupes
		end
		build.mainSocketGroup = choix
		build.buildFlag = true
		runCallback("OnFrame")
	end
	local env = build.calcsTab.mainEnv
	assert(env.weaponSet == b.ensemble, b.id .. " : PoB tient l'ensemble " .. tostring(env.weaponSet))
	local o = env.player.output
	local stats = {}
	for _, n in ipairs(entree.stats) do
		local v = o[n]
		if type(v) == "number" and v == v and math.abs(v) < 1e300 then stats[n] = v
		elseif type(v) == "boolean" then stats[n] = v end
	end
	-- modificateurs bruts venus de l'arbre et de l'équipement, avant toute condition (sauf l'Ensemble d'armes : PoB garde
	-- les passifs de tous les ensembles et les départage par une condition)
	local sommes = {}
	local function autreEnsemble(m)
		for _, t in ipairs(m) do
			local n = t.type == "Condition" and type(t.var) == "string" and t.var:match("^WeaponSet(%d)$")
			if n and tonumber(n) ~= b.ensemble then return true end
		end
	end
	local function ajouter(db)
		for nom, liste in pairs(db.mods) do
			for _, m in ipairs(liste) do
				local origine = type(m.source) == "string" and m.source:match("^(%a+):")
				if (origine == "Tree" or origine == "Item") and not autreEnsemble(m) then
					local cle = table.concat({ nom, m.type, tostring(m.flags or 0), tostring(m.keywordFlags or 0), origine }, "|")
					local s = sommes[cle] or { 0, 0 }
					if type(m.value) == "number" then s[1] = s[1] + m.value end
					s[2] = s[2] + 1
					sommes[cle] = s
				end
			end
		end
		if db.parent then ajouter(db.parent) end
	end
	ajouter(env.modDB)
	for _, s in pairs(sommes) do commun.liste(s) end
	-- conditions posées par l'aptitude principale par défaut de PoB (« a touché récemment »…)
	local conditions = {}
	for n, v in pairs(env.modDB.conditions) do if v == true then conditions[#conditions + 1] = n end end
	table.sort(conditions)
	-- défenses propres à chaque objet, telles que PoB les lit
	local objets = {}
	for slot, it in pairs(env.player.itemList) do
		local d = it.armourData
		objets[slot] = commun.objet({
			base = it.baseName,
			armure = d and d.Armour or nil, evasion = d and it:GetArmourDataValue("Evasion", build.characterLevel) or nil,
			bouclier = d and it:GetArmourDataValue("EnergyShield", build.characterLevel) or nil, blocage = d and d.BlockChance or nil,
			esprit = it.spiritValue or nil, qualite = it.quality or nil,
		})
	end
	-- survie contre chaque genre d'ennemi
	local survie = {}
	for genre, nom in pairs(entree.ennemis) do
		build.configTab.input.enemyIsBoss = nom
		build.configTab:BuildModList()
		build.buildFlag = true
		runCallback("OnFrame")
		local e = build.calcsTab.mainEnv
		local valeurs = {}
		for _, n in ipairs(entree.survie) do
			local v = e.player.output[n]
			valeurs[n] = v == math.huge and "inf" or v -- « inf » : ce type de dégâts ne peut pas tuer
		end
		survie[genre] = { ennemi = e.enemyLevel, stats = commun.objet(valeurs) }
	end
	out[b.id] = {
		survie = commun.objet(survie),
		niveau = build.characterLevel, passifs = (function() local n = 0 for _ in pairs(env.allocNodes) do n = n + 1 end return n end)(),
		ennemi = env.enemyLevel, conditions = commun.liste(conditions),
		stats = commun.objet(stats), sommes = commun.objet(sommes), objets = commun.objet(objets),
	}
end
commun.ecrire(SORTIE, commun.objet(out))
