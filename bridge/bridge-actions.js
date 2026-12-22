// The actions this town shares with other agent sites, through its action bridge.
// bridge/agent-manifest.json loads this module in the bridge frame, which has no page. So
// it reads the town's published data directly. Each read has the name and the input of the
// page's own action (js/action-schemas.js), so the town's instructions fit both.
// The consultation request is in consult-window.js.
import { TOWN } from "../js/town-data.js";
import { HouseSearch } from "../js/house-search.js";
import { SupportRules } from "../js/support-rules.js";
import { TownGuide } from "../js/town-guide.js";
import { TownPage } from "../js/town-page.js";
import { ActionSchemas } from "../js/action-schemas.js";
import { ConsultWindow } from "./consult-window.js";

/**
 * Shares the town's reads with every agent site, and the consultation request with
 * Engawa.
 *
 * A partner's agent calls them from the partner's page. Each read runs here, in a hidden
 * frame on this town's own site, with the town's own code. They return only what the
 * public page shows, worked out for the facts the caller sends, and they keep nothing and
 * send nothing anywhere.
 */
class BridgeActions {
  /**
   * Every site on the web may run these reads: they return only the town's public rules
   * and listings, applied to the facts the caller gives.
   */
  static EVERY_SITE = ["*"];

  /**
   * The town's page, next to this folder, for links.
   */
  static PAGE = new URL("../index.html", import.meta.url).href;

  /**
   * Register the shared reads and the consultation request with the bridge's registry.
   *
   * :param actions: The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    const search = new HouseSearch(TOWN);
    const rules = new SupportRules(TOWN);
    const shared = { availability: "bridge", callerOrigins: BridgeActions.EVERY_SITE };
    actions.register({
      ...ActionSchemas.guide(() => TownGuide.read(TOWN, BridgeActions.PAGE)),
      ...shared,
    });
    actions.register({
      ...ActionSchemas.findHouses((args) => TownPage.withLinks(search.find(args), BridgeActions.PAGE)),
      ...shared,
    });
    actions.register({
      ...ActionSchemas.estimateSupport(BridgeActions.estimate.bind(null, rules), search.ids()),
      ...shared,
    });
    actions.register(ConsultWindow.definition());
  }

  /**
   * Estimate the support for a household, and for one house if it names one.
   *
   * :param rules: The town's rules.
   * :param args: The household's facts and an optional houseId.
   * :return: The estimate, or {ok: false, reason}.
   */
  static estimate(rules, args) {
    const { houseId, ...facts } = args;
    return rules.estimate(facts, houseId || null);
  }
}

export const registerActions = BridgeActions.registerActions;
