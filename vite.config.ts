import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { localHandler } from './server/handler';
import { createRedisLookup } from './server/production';
import { createHandler } from './server/handler';
import type { LookupResponse } from './src/features/company-intelligence/types';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'OGD_');
  const redisEnv = loadEnv(mode, process.cwd(), 'UPSTASH_');
  const mock = async (id:string): Promise<LookupResponse> => {
    const names: Record<string,string> = {'U62013MH2023PTC411571':'FILESURE INDIA PRIVATE LIMITED','AAA-5960':'TAKESHOTCUT FILMS LLP'};
    await new Promise(resolve => setTimeout(resolve,300));
    if (!names[id]) return {ok:false,error:'not_found'};
    const llp = id.startsWith('AAA');
    return {ok:true,profile:{identifier:id,kind:llp?'LLPIN':'CIN',name:names[id],status:'Active',state:'Maharashtra',registrar:'RoC Mumbai',incorporationDate:llp?'2011-08-18':'2023-10-05',address:'Sample registered office, Maharashtra',industry:'Business Services',...(llp?{}:{companyClass:'Private',listing:'Unlisted',category:'Company limited by shares',authorizedCapital:'1000000'}),datasetUpdated:'2026-10-13T09:47:32Z',retrievedAt:new Date().toISOString()}};
  };
  return {plugins:[react(),{name:'local-company-lookup',configureServer(server) {
    const hasRedisConfig = Boolean(redisEnv.UPSTASH_REDIS_REST_URL || redisEnv.UPSTASH_REDIS_REST_TOKEN);
    const handler = process.env.OGD_MOCK === '1' ? createHandler(mock) :
      hasRedisConfig ? createHandler(createRedisLookup({ ...env, ...redisEnv })) : localHandler(env.OGD_API_KEY);
    server.middlewares.use('/api/company-lookup', (req,res) => { void handler(req,res); });
  }}],test:{include:['tests/**/*.test.ts'],environment:'node'}};
});
