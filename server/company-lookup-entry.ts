import { createHandler } from './handler';
import { createProductionLookup, vercelClientAddress } from './production';

// Disabled by default. Missing configuration or Redis failures fail closed.
export default createHandler(createProductionLookup(process.env), { clientAddress: vercelClientAddress });
