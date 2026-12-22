// Registers the town page's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Each action wraps an operation the page itself uses (js/town-page.js), so the assistant
// and the page share one set of rules: the town's published data in js/town-data.js.
import { App } from "./js/app.js";
import { ActionSchemas } from "./js/action-schemas.js";

/**
 * Describes the page's operations as actions the town's assistant can call.
 */
class SiteActions {
  /**
   * Register every page action with the runtime.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const page = App.start();
    const houseIds = page.search.ids();
    actions.register(ActionSchemas.guide(() => page.readGuide()));
    actions.register(ActionSchemas.findHouses((args) => page.findHouses(args)));
    actions.register(ActionSchemas.estimateSupport((args) => page.estimate(args), houseIds));
    actions.register(ActionSchemas.prepareConsultation((args) => page.prepareConsultation(args), houseIds));
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;
