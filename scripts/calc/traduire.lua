-- Traduit des lignes de texte anglaises en modificateurs, avec l'analyseur de Path of Building (Modules/ModParser.lua).
-- Entrée (arg[1]) : JSON, liste de groupes de lignes (les lignes d'un même passif ou d'un même affixe, dans l'ordre).
-- Sortie (arg[2]) : JSON { gabarits = { [texte avec # à la place des nombres] = … }, etats = { [ligne] = "ok"|"reste"|"non" } }
--
-- Chaque nombre d'une ligne est remplacé par « # ». La valeur d'un modificateur est une fonction des nombres de la
-- ligne : on la déduit en relisant la ligne avec d'autres nombres. Quand la structure change avec le nombre (ou que
-- la fonction n'est pas linéaire), ce nombre reste « littéral » : une entrée par valeur rencontrée.
local ENTREE, SORTIE = arg[1], arg[2] -- « arg » est vidé par le démarrage de PoB
dofile("HeadlessWrapper.lua")
local json = require("dkjson")

local function lire(f) local h = assert(io.open(f, "rb")); local t = h:read("*a"); h:close(); return t end
local groupes = json.decode(lire(ENTREE))

-- « 10. » en fin de phrase : le point n'est pas un nombre
local function decouper(ligne)
	local nombres, morceaux, pos = {}, {}, 1
	while true do
		local a, b = ligne:find("%d+", pos)
		if not a then break end
		local c, d = ligne:find("^%.%d+", b + 1)
		if c then b = d end
		morceaux[#morceaux + 1] = ligne:sub(pos, a - 1)
		nombres[#nombres + 1] = ligne:sub(a, b)
		pos = b + 1
	end
	morceaux[#morceaux + 1] = ligne:sub(pos)
	return morceaux, nombres
end
local function recoller(morceaux, nombres)
	local out = {}
	for i, m in ipairs(morceaux) do
		out[#out + 1] = m
		if nombres[i] then out[#out + 1] = tostring(nombres[i]) end
	end
	return table.concat(out)
end

-- Mise à plat d'une valeur Lua : structure (texte) + feuilles numériques. false si elle contient une fonction.
local function aplatir(v, feuilles, vus)
	local t = type(v)
	if t == "number" then
		feuilles[#feuilles + 1] = v
		return "#"
	elseif t == "string" then return string.format("%q", v)
	elseif t == "boolean" then return tostring(v)
	elseif t == "table" then
		if vus[v] then return nil end
		vus[v] = true
		local cles = {}
		for k in pairs(v) do cles[#cles + 1] = k end
		table.sort(cles, function(a, b)
			if type(a) == type(b) then return a < b end
			return type(a) == "number"
		end)
		local out = {}
		for _, k in ipairs(cles) do
			local s = aplatir(v[k], feuilles, vus)
			if not s then return nil end
			out[#out + 1] = tostring(k) .. "=" .. s
		end
		vus[v] = nil
		return "{" .. table.concat(out, ",") .. "}"
	end
	return nil
end

local function analyser(ligne, comb)
	local ok, liste, reste = pcall(modLib.parseMod, ligne, comb)
	if not ok then return nil, "erreur" end
	return liste, reste
end

-- Réécrit la valeur en remplaçant les feuilles variables par { ["$"] = { constante, i1, pente1, … } }
local function ecrire(v, formules, compteur)
	local t = type(v)
	if t == "number" then
		compteur.n = compteur.n + 1
		local f = formules and formules[compteur.n]
		if f then return f end
		return v
	elseif t ~= "table" then return v end
	local cles, tableau = {}, true
	for k in pairs(v) do
		cles[#cles + 1] = k
		if type(k) ~= "number" then tableau = false end
	end
	table.sort(cles, function(a, b)
		if type(a) == type(b) then return a < b end
		return type(a) == "number"
	end)
	local out, tags = {}, {}
	for _, k in ipairs(cles) do
		local x = ecrire(v[k], formules, compteur)
		if type(k) == "number" and not tableau then tags[#tags + 1] = x else out[k] = x end
	end
	if #tags > 0 then out.tags = tags end
	if (out.flags == 0) then out.flags = nil end
	if (out.keywordFlags == 0) then out.keywordFlags = nil end
	return setmetatable(out, { __jsontype = (tableau and #cles > 0) and "array" or "object" })
end

local gabarits = {}   -- gabarit -> { lignes = { ligne = true }, … }
local ordre = {}
local etats = {}
local restes = {}

local function noter(ligne)
	local morceaux = decouper(ligne)
	local g = table.concat(morceaux, "#")
	if not gabarits[g] then
		gabarits[g] = { lignes = {}, vues = {} }
		ordre[#ordre + 1] = g
	end
	if not gabarits[g].vues[ligne] then
		gabarits[g].vues[ligne] = true
		table.insert(gabarits[g].lignes, ligne)
	end
end

for _, groupe in ipairs(groupes) do
	local i = 1
	while groupe[i] do
		local ligne = groupe[i]
		local liste, reste = analyser(ligne)
		if liste and not reste then
			noter(ligne)
			etats[ligne] = "ok"
		else
			-- comme PassiveTree:ProcessStats : essayer avec les lignes suivantes
			local trouve
			local comb = ligne
			for j = i + 1, #groupe do
				comb = comb .. " " .. groupe[j]
				local l2, r2 = analyser(comb, true)
				if l2 and not r2 then
					noter(comb)
					for k = i, j do if etats[groupe[k]] ~= "ok" then etats[groupe[k]] = "ok" end end
					i, trouve = j, true
					break
				end
			end
			if not trouve and etats[ligne] ~= "ok" then
				etats[ligne] = liste and #liste > 0 and "reste" or "non"
				if reste and reste ~= "erreur" then restes[ligne] = reste end
			end
		end
		i = i + 1
	end
end

-- Formules : pour chaque gabarit, déduire la dépendance aux nombres sur sa première ligne, la vérifier sur les autres
local function structure(ligne)
	local liste, reste = analyser(ligne, true)
	if not liste or reste then return nil end
	local f = {}
	local s = aplatir(liste, f, {})
	return s, f, liste
end
local function autre(n, pas)
	if n:find("%.") then return tostring(tonumber(n) + pas + 0.25) end
	return tostring(tonumber(n) + pas)
end
local function proche(a, b) return math.abs(a - b) <= 1e-6 * math.max(1, math.abs(a), math.abs(b)) end

local function deduire(ligne)
	local morceaux, nombres = decouper(ligne)
	local s0, f0 = structure(ligne)
	if not s0 then return nil end
	local litteral, pentes = {}, {}
	for i, n in ipairs(nombres) do
		local ok = true
		local p
		for _, pas in ipairs({ 3, 8 }) do
			local copie = {}
			for k, x in ipairs(nombres) do copie[k] = x end
			copie[i] = autre(n, pas)
			local s1, f1 = structure(recoller(morceaux, copie))
			if s1 ~= s0 then ok = false break end
			local d = tonumber(copie[i]) - tonumber(n)
			local q = {}
			for k = 1, #f0 do q[k] = (f1[k] - f0[k]) / d end
			if p then for k = 1, #f0 do if not proche(p[k], q[k]) then ok = false end end else p = q end
			if not ok then break end
		end
		if ok then pentes[i] = p else litteral[i] = true end
	end
	return { morceaux = morceaux, nombres = nombres, s0 = s0, f0 = f0, litteral = litteral, pentes = pentes }
end
local function predire(d, nombres, litteral)
	local out = {}
	for k = 1, #d.f0 do
		local v = d.f0[k]
		for i, n in ipairs(nombres) do
			if not litteral[i] and d.pentes[i] then v = v + d.pentes[i][k] * (tonumber(n) - tonumber(d.nombres[i])) end
		end
		out[k] = v
	end
	return out
end

local sortie = {}
local fonctions = {}
for _, g in ipairs(ordre) do
	local lignes = gabarits[g].lignes
	local litteral = {}
	local ded = {}
	for _, l in ipairs(lignes) do
		-- les autres lignes du gabarit : seulement une vérification quand la première prédit déjà leur résultat
		local d0 = ded[1]
		local ok = false
		if d0 then
			local _, nombres = decouper(l)
			local s, f = structure(l)
			if s == d0.s0 then
				ok = true
				for i in pairs(litteral) do if nombres[i] ~= d0.nombres[i] then ok = false end end
				if ok then for k, v in ipairs(predire(d0, nombres, litteral)) do if not proche(v, f[k]) then ok = false end end end
			end
		end
		if not ok then
			local d = deduire(l)
			if d then
				d.ligne = l
				ded[#ded + 1] = d
				for i in pairs(d.litteral) do litteral[i] = true end
				-- deux lignes du même gabarit avec des structures différentes : les nombres qui diffèrent sont littéraux
				local p = ded[1]
				if p ~= d then
					local meme = p.s0 == d.s0
					if meme then for k, v in ipairs(predire(p, d.nombres, litteral)) do if not proche(v, d.f0[k]) then meme = false end end end
					if not meme then for i, n in ipairs(d.nombres) do if n ~= p.nombres[i] then litteral[i] = true end end end
				end
			else
				fonctions[#fonctions + 1] = l
			end
		end
	end
	if #ded > 0 then
		local idx = {}
		for i in pairs(litteral) do idx[#idx + 1] = i end
		table.sort(idx)
		local function mods(l)
			local d = deduire(l)
			local formules = {}
			for k = 1, #d.f0 do
				local f, c = {}, d.f0[k]
				for i in ipairs(d.nombres) do
					local p = not litteral[i] and d.pentes[i] and d.pentes[i][k] or 0
					if not proche(p, 0) then
						c = c - p * tonumber(d.nombres[i])
						f[#f + 1] = i
						f[#f + 1] = p
					end
				end
				if #f > 0 then
					if math.abs(c) < 1e-9 then c = 0 end
					formules[k] = setmetatable({ ["$"] = setmetatable({ c, unpack(f) }, { __jsontype = "array" }) }, { __jsontype = "object" })
				end
			end
			local _, _, liste = structure(l)
			return ecrire(liste, formules, { n = 0 })
		end
		if #idx == 0 then
			sortie[g] = { mods = mods(ded[1].ligne) }
		else
			local cas = {}
			for _, l in ipairs(lignes) do
				local _, nombres = decouper(l)
				local cle = {}
				for _, i in ipairs(idx) do cle[#cle + 1] = nombres[i] end
				cle = table.concat(cle, "|")
				if not cas[cle] and structure(l) then cas[cle] = mods(l) end
			end
			sortie[g] = { litteraux = setmetatable(idx, { __jsontype = "array" }), cas = cas }
		end
	end
end

local h = assert(io.open(SORTIE, "wb"))
h:write(json.encode({ gabarits = sortie, etats = etats, restes = restes, fonctions = setmetatable(fonctions, { __jsontype = "array" }) }))
h:close()
