export class LuaRedis {
  constructor(time?: number);
  time: number;
  fail: boolean;
  commands: number;
  advance(ms: number): void;
  eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown>;
}
