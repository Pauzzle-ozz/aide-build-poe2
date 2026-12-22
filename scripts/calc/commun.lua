-- Outils partagés par les scripts Lua lancés dans Path of Building (lecture et écriture des échanges en JSON).
local commun = {}
local json = require("dkjson")

function commun.lire(f)
	local h = assert(io.open(f, "rb"))
	local t = h:read("*a")
	h:close()
	return json.decode(t)
end

function commun.ecrire(f, v)
	local h = assert(io.open(f, "wb"))
	h:write(json.encode(v))
	h:close()
end

function commun.liste(t) return setmetatable(t, { __jsontype = "array" }) end
function commun.objet(t) return setmetatable(t, { __jsontype = "object" }) end

-- Copie d'une valeur pour le JSON : { name, type, value, flags, keywordFlags, source, tags = {…} } pour un modificateur ;
-- nil quand elle contient une fonction ou un objet de PoB
function commun.nettoyer(v, profondeur)
	profondeur = profondeur or 0
	local t = type(v)
	if t == "number" then
		if v ~= v or v == math.huge or v == -math.huge then return tostring(v) end
		return v
	elseif t == "string" or t == "boolean" then return v
	elseif t ~= "table" or profondeur > 8 then return nil end
	local out, tags, tableau, n = {}, {}, true, 0
	for k in pairs(v) do
		n = n + 1
		if type(k) ~= "number" then tableau = false end
	end
	for k, x in pairs(v) do
		local y = commun.nettoyer(x, profondeur + 1)
		if y == nil then return nil end
		if type(k) == "number" and not tableau then tags[k] = y
		elseif type(k) == "number" then out[k] = y
		else out[k] = y end
	end
	if next(tags) then out.tags = commun.liste(tags) end
	if out.flags == 0 then out.flags = nil end
	if out.keywordFlags == 0 then out.keywordFlags = nil end
	return setmetatable(out, { __jsontype = (tableau and n > 0) and "array" or "object" })
end

return commun
