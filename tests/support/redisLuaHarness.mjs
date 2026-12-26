import { lua, lauxlib, lualib, to_luastring, to_jsstring } from 'fengari';

// Executes the actual Lua scripts against a deterministic, in-memory Redis command model.
// This is a test double and does not establish Upstash connectivity.
export class LuaRedis {
  constructor(time = Date.UTC(2026, 0, 1, 12)) {
    this.time = time;
    this.data = new Map();
    this.fail = false;
    this.commands = 0;
  }
  advance(ms) { this.time += ms; }
  entry(key) {
    const value = this.data.get(key);
    if (value && value.until !== undefined && value.until <= this.time) {
      this.data.delete(key);
      return undefined;
    }
    return value;
  }
  command(parts) {
    this.commands++;
    const [command, key, value, mode, ttl] = parts;
    const entry = this.entry(key);
    switch (command.toUpperCase()) {
      case 'TIME': return [String(Math.floor(this.time / 1000)), String((this.time % 1000) * 1000)];
      case 'GET': return entry?.value ?? null;
      case 'INCR': {
        const next = Number(entry?.value ?? 0) + 1;
        this.data.set(key, { ...entry, value: String(next) });
        return next;
      }
      case 'PEXPIRE':
        if (!entry) return 0;
        entry.until = this.time + Number(value); return 1;
      case 'PEXPIREAT':
        if (!entry) return 0;
        entry.until = Number(value); return 1;
      case 'PTTL': return !entry ? -2 : entry.until === undefined ? -1 : entry.until - this.time;
      case 'SET':
        if (mode !== 'PX') throw Error('Unsupported SET');
        this.data.set(key, { value, until: this.time + Number(ttl) }); return 'OK';
      case 'DEL': return this.data.delete(key) ? 1 : 0;
      default: throw Error('Unsupported Redis command ' + command);
    }
  }
  async eval(script, keys, args) {
    if (this.fail) throw Error('Redis unavailable');
    const L = lauxlib.luaL_newstate();
    lualib.luaL_openlibs(L);
    const push = value => {
      if (value === null || value === undefined) lua.lua_pushnil(L);
      else if (typeof value === 'number') lua.lua_pushnumber(L, value);
      else if (Array.isArray(value)) {
        lua.lua_createtable(L, value.length, 0);
        value.forEach((v, i) => { push(v); lua.lua_seti(L, -2, i + 1); });
      } else lua.lua_pushstring(L, to_luastring(String(value)));
    };
    const read = index => {
      const type = lua.lua_type(L, index);
      if (type === lua.LUA_TSTRING) return to_jsstring(lua.lua_tostring(L, index));
      if (type === lua.LUA_TNUMBER) return lua.lua_tonumber(L, index);
      if (type === lua.LUA_TTABLE) {
        const result = [];
        const absolute = lua.lua_absindex(L, index);
        const length = lua.lua_rawlen(L, absolute);
        for (let i = 1; i <= length; i++) {
          lua.lua_geti(L, absolute, i);
          result.push(read(-1)); lua.lua_pop(L, 1);
        }
        return result;
      }
      return null;
    };
    lua.lua_newtable(L);
    lua.lua_pushcfunction(L, state => {
      try {
        const parts = Array.from({ length: lua.lua_gettop(state) }, (_, i) => read(i + 1));
        push(this.command(parts));
        return 1;
      } catch {
        lua.lua_pushliteral(state, 'Redis command failed');
        return lua.lua_error(state);
      }
    });
    lua.lua_setfield(L, -2, to_luastring('call'));
    lua.lua_setglobal(L, to_luastring('redis'));
    push(keys); lua.lua_setglobal(L, to_luastring('KEYS'));
    push(args); lua.lua_setglobal(L, to_luastring('ARGV'));
    if (lauxlib.luaL_loadstring(L, to_luastring(script)) !== lua.LUA_OK ||
      lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) {
      throw Error('Lua evaluation failed: ' + to_jsstring(lua.lua_tostring(L, -1)));
    }
    const result = read(-1);
    lua.lua_close(L);
    return result;
  }
}
