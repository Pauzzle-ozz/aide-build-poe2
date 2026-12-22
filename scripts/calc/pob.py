# Fait tourner Path of Building (PoE2) sans fenêtre, avec le LuaJIT fourni dans son dossier runtime/ (Windows).
# Appelé par scripts/calc/pob-natif.mjs : python -I pob.py <dossier de PoB> <script.lua> [arguments...]
# Le script Lua s'exécute dans src/ de PoB ; ses arguments sont dans la table globale « arg ».
import ctypes
import os
import sys

pob, script = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
rt = os.path.join(pob, 'runtime')
os.add_dll_directory(rt)
lua = ctypes.CDLL(os.path.join(rt, 'lua51.dll'))
P, I, S, Z = ctypes.c_void_p, ctypes.c_int, ctypes.c_char_p, ctypes.c_size_t
for nom, types, retour in [
    ('luaL_newstate', [], P),
    ('luaL_openlibs', [P], None),
    ('luaL_loadbuffer', [P, S, Z, S], I),
    ('lua_pcall', [P, I, I, I], I),
    ('lua_tolstring', [P, I, P], S),
]:
    f = getattr(lua, nom)
    f.argtypes, f.restype = types, retour

L = lua.luaL_newstate()
lua.luaL_openlibs(L)


def executer(code, nom):
    b = code.encode('utf8')
    if lua.luaL_loadbuffer(L, b, len(b), nom.encode('utf8')) or lua.lua_pcall(L, 0, 0, 0):
        sys.stdout.flush()
        sys.stderr.write('Erreur Lua : ' + (lua.lua_tolstring(L, -1, None) or b'?').decode('utf8', 'replace') + '\n')
        sys.exit(1)


def chaine(s):
    return '"' + s.replace('\\', '/').replace('"', '\\"') + '"'


r = rt.replace('\\', '/')
executer(
    f'package.path = "{r}/lua/?.lua;{r}/lua/?/init.lua;" .. package.path\n'
    f'package.cpath = "{r}/?.dll;" .. package.cpath\n'
    f'arg = {{ {", ".join(chaine(a) for a in sys.argv[3:])} }}\n',
    '=demarrage',
)
with open(script, encoding='utf8') as f:
    code = f.read()
os.chdir(os.path.join(pob, 'src'))
executer(code, '@' + os.path.basename(script))
