// The town's actions as the assistant sees them: names, descriptions and inputs. The
// page's actions (site-actions.js) and the actions the bridge shares with other sites
// (bridge/bridge-actions.js) both use these, so a request means the same on either side.
import { TOWN } from "./town-data.js";
import { SupportRules } from "./support-rules.js";
import { HouseSearch } from "./house-search.js";
import { ConsultStore } from "./consult-store.js";

/**
 * Describes the town's actions.
 */
export class ActionSchemas {
  /**
   * The household's facts. Every one is optional: give only what is known.
   *
   * :return: The JSON schema properties.
   */
  static householdProperties() {
    return {
      adults: {
        type: "integer",
        minimum: 1,
        maximum: 6,
        description: "Adults moving.",
      },
      childrenAges: {
        type: "array",
        maxItems: 8,
        items: { type: "integer", minimum: 0, maximum: 25 },
        description: "Each child's age in years, such as [3, 7]. [] for no children.",
      },
      yearsIn23Wards: {
        type: "integer",
        minimum: 0,
        maximum: 10,
        description: "Of the last 10 years, how many the household lived in, or commuted to, Tokyo's 23 wards.",
      },
      livedThereLastYear: {
        type: "boolean",
        description: "True when those years include the whole year just before the move.",
      },
      work: {
        type: "string",
        enum: SupportRules.WORK_PLANS,
        description: "Work after the move: local_job (someone takes a job listed on the prefecture's job site), remote_only (everyone keeps their current jobs, working remotely), startup (someone starts a business) or undecided.",
      },
    };
  }

  /**
   * The read of the town's guide.
   *
   * :param execute: The function that runs it.
   * :return: The action definition, without where it may run.
   */
  static guide(execute) {
    return {
      name: "get_town_guide",
      description: `Read ${TOWN.name}: its support programmes with their conditions in plain words, other benefits, daily life (schools, doctors, transport, seasons, work, neighbours), the desk with its hours, today's date, what this site cannot do, and links to this site's pages. Changes nothing. Call it before you answer about the town, and for any link you give.`,
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: execute,
    };
  }

  /**
   * The house search.
   *
   * :param execute: The function that runs it.
   * :return: The action definition, without where it may run.
   */
  static findHouses(execute) {
    return {
      name: "find_houses",
      description: `List ${TOWN.name}'s vacant houses (akiya bank) that fit a budget and needs, cheapest to the household first: price, repairs, the support it likely gets and what it would pay (youWouldPayYen), rooms, the distance to the elementary school, hazard zones, status and a link; plus up to 3 near misses with what each misses. Put the household's facts in household so its support counts. Changes nothing.`,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          maxTotalYen: {
            type: "integer",
            minimum: 0,
            maximum: 200000000,
            description: "The most the household will spend on price plus repairs, in yen, before support.",
          },
          maxSchoolKm: {
            type: "number",
            minimum: 0,
            maximum: 50,
            description: "The farthest the elementary school may be, in km.",
          },
          minRooms: {
            type: "integer",
            minimum: 1,
            maximum: 10,
            description: "The fewest rooms the household needs.",
          },
          needs: {
            type: "array",
            maxItems: 9,
            items: { type: "string", enum: HouseSearch.NEEDS },
            description: "Features the house must have, or outside_hazard_zones.",
          },
          includeUnderNegotiation: {
            type: "boolean",
            description: "True to include houses another buyer is negotiating for.",
          },
          household: {
            type: "object",
            additionalProperties: false,
            properties: ActionSchemas.householdProperties(),
            description: "The household's facts, so each house shows its support and what the household would pay.",
          },
        },
      },
      execute: execute,
    };
  }

  /**
   * The support estimate.
   *
   * :param execute: The function that runs it.
   * :param houseIds: The house ids of the listing.
   * :return: The action definition, without where it may run.
   */
  static estimateSupport(execute, houseIds) {
    return {
      name: "estimate_support",
      description: `Work out with ${TOWN.name}'s own rules which support programmes a household gets: each one's status (qualifies, might_qualify, does_not_qualify), amount, the conditions missed or not known, obligations such as repaying if they leave early, and how the total changes with another work plan. With houseId, also that house's support and what they would pay for it. Give only facts you know; never guess one. Changes nothing.`,
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        properties: {
          ...ActionSchemas.householdProperties(),
          houseId: {
            type: "string",
            enum: houseIds,
            description: "A house id from find_houses, to include that house.",
          },
        },
      },
      execute: execute,
    };
  }

  /**
   * The consultation request's fields, shared by the page's form and the window.
   *
   * :param houseIds: The house ids of the listing.
   * :return: The JSON schema properties.
   */
  static consultationProperties(houseIds) {
    return {
      topic: {
        type: "string",
        enum: Object.keys(ConsultStore.TOPICS),
        description: "What to talk about: support, house_viewing, trial_stay, schools_and_childcare or other.",
      },
      format: {
        type: "string",
        enum: TOWN.desk.formats,
        description: "How the desk should talk with the visitor.",
      },
      houseId: {
        type: "string",
        enum: houseIds,
        description: "The house to talk about, by its id. Needed for house_viewing.",
      },
      situation: {
        type: "string",
        maxLength: 200,
        description: "The household's situation as the visitor agreed to share it, such as the facts you asked about. Never names, addresses, employers, phone numbers or emails.",
      },
      question: {
        type: "string",
        maxLength: 300,
        description: "The visitor's question for the desk, in their words. No personal details.",
      },
    };
  }

  /**
   * The page's own consultation action: fill in the desk form for the visitor.
   *
   * :param execute: The function that runs it.
   * :param houseIds: The house ids of the listing.
   * :return: The action definition.
   */
  static prepareConsultation(execute, houseIds) {
    return {
      name: "prepare_consultation",
      description: `Call it only when the visitor asks to contact ${TOWN.desk.name}. Fills in the desk form on this page with the topic, the house and how to talk; the visitor then types their own name and email there and sends it, so never ask for them. Returns what was filled in, or ok false with the desk's reason.`,
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "format"],
        properties: ActionSchemas.consultationProperties(houseIds),
      },
      execute: execute,
    };
  }
}
