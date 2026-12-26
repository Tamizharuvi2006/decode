import { createHandler } from '../server/handler';
import { createProductionLookup, vercelClientAddress } from '../server/production';

// Disabled by default. Missing configuration or Redis failures fail closed.
export default createHandler(createProductionLookup(process.env), { clientAddress: vercelClientAddress });
