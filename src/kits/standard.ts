// The kits every wrapper entry point (server, owner app, MCP card, panel)
// has registered, as the editor had them built in before the kit door.
// Importing this file registers them (once; registering again replaces).
import { registerEarthKit } from './earth';

registerEarthKit();
