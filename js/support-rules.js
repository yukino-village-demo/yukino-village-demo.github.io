// Runs a town's published support rules (town-data.js) against a household's facts.
//
// The rules are data: each program lists its conditions and how its amount is worked out.
// This class reads them; it holds no town's numbers of its own. The town's page, its
// assistant and every site that asks the town through its bridge use this same class, so
// they always give the same answer.
//
// It needs no name, address, employer, income, phone or email, and it takes none.

/**
 * Works out which support programs a household qualifies for, and how much.
 */
export class SupportRules {
  /**
   * The household's possible work plans after the move.
   * local_job: someone takes a job listed on the prefecture's job site.
   * remote_only: everyone keeps their current jobs and works remotely.
   * startup: someone starts a business with the prefecture's startup grant.
   * undecided: not known yet.
   */
  static WORK_PLANS = ["local_job", "remote_only", "startup", "undecided"];

  /**
   * Readable words for each work plan.
   */
  static WORK_WORDS = {
    local_job: "someone takes a local job",
    remote_only: "everyone keeps working remotely",
    startup: "someone starts a business",
    undecided: "work plan not decided",
  };

  /**
   * The facts a household can give, with their limits. Every one is optional: a rule that
   * needs a missing fact gives "might qualify" instead of guessing.
   */
  static FACTS = ["adults", "childrenAges", "yearsIn23Wards", "livedThereLastYear", "work"];

  /**
   * :param town: The town's published data (TOWN from town-data.js).
   */
  constructor(town) {
    this.town = town;
  }

  /**
   * Work out the facts the rules read from what the household gave.
   *
   * :param facts: adults, childrenAges, yearsIn23Wards, livedThereLastYear and work, each
   *   optional.
   * :return: The same facts plus the counts the rules use, with null for unknown values.
   */
  static derive(facts = {}) {
    const known = (value) => value !== undefined && value !== null;
    const ages = Array.isArray(facts.childrenAges) ? facts.childrenAges.filter(Number.isInteger) : null;
    const work = SupportRules.WORK_PLANS.includes(facts.work) && facts.work !== "undecided" ? facts.work : null;
    return {
      adults: known(facts.adults) ? facts.adults : null,
      childrenAges: ages,
      childrenUnder18: ages ? ages.filter((age) => age < 18).length : null,
      childrenUnder15: ages ? ages.filter((age) => age < 15).length : null,
      yearsIn23Wards: known(facts.yearsIn23Wards) ? facts.yearsIn23Wards : null,
      livedThereLastYear: known(facts.livedThereLastYear) ? facts.livedThereLastYear : null,
      work: work,
      single: known(facts.adults) && ages !== null ? facts.adults === 1 && ages.length === 0 : null,
    };
  }

  /**
   * Check one condition against the facts.
   *
   * :param condition: {fact, op, value, text} from the town's data.
   * :param facts: The derived facts.
   * :return: true, false, or null when the fact is unknown.
   */
  static check(condition, facts) {
    const actual = facts[condition.fact];
    if (actual === null || actual === undefined) {
      return null;
    }
    switch (condition.op) {
      case ">=":
        return actual >= condition.value;
      case "<=":
        return actual <= condition.value;
      case "==":
        return actual === condition.value;
      case "in":
        return condition.value.includes(actual);
      default:
        throw new Error(`Unknown rule operator ${condition.op}.`);
    }
  }

  /**
   * Work out a program's amount for these facts and, for a house program, this house.
   *
   * :param amount: The program's amount rule.
   * :param facts: The derived facts.
   * :param house: The house, for share rules.
   * :return: {yen, exact}: exact is false when a missing fact could change the amount.
   */
  static amountFor(amount, facts, house) {
    switch (amount.kind) {
      case "household": {
        // A single adult with no children gets the single amount.
        const base = facts.single === true ? amount.single : amount.household;
        const children = facts.childrenUnder18 || 0;
        return {
          yen: base + children * (amount.perChildUnder18 || 0),
          exact: facts.single !== null && facts.childrenUnder18 !== null,
        };
      }
      case "flat":
        return {
          yen: facts.single === true ? amount.single : amount.household,
          exact: facts.single !== null,
        };
      case "perChild": {
        const count = facts.childrenAges ? facts.childrenAges.filter((age) => age < amount.underAge).length : 0;
        return {
          yen: count * amount.perChild,
          exact: facts.childrenAges !== null,
        };
      }
      case "annual":
        return {
          yen: amount.perYear * amount.years,
          exact: true,
        };
      case "share": {
        const base = amount.of === "price" ? house.priceYen : house.repairsYen;
        return {
          yen: Math.min(Math.floor(base * amount.rate), amount.cap),
          exact: true,
        };
      }
      default:
        throw new Error(`Unknown amount rule ${amount.kind}.`);
    }
  }

  /**
   * Evaluate one program.
   *
   * :param program: The program from the town's data.
   * :param facts: The derived facts.
   * :param house: The house, for a house program.
   * :return: The program's id, names, status, amount and the conditions met, missed and
   *   unknown.
   */
  static evaluate(program, facts, house = null) {
    const met = [];
    const missed = [];
    const unknown = [];
    for (const condition of program.conditions) {
      const result = SupportRules.check(condition, facts);
      if (result === true) {
        met.push(condition.text);
      } else if (result === false) {
        missed.push(condition.text);
      } else {
        unknown.push(condition.text);
      }
    }
    const amount = SupportRules.amountFor(program.amount, facts, house);
    let status = "qualifies";
    if (missed.length) {
      status = "does_not_qualify";
    } else if (unknown.length || !amount.exact) {
      status = "might_qualify";
    }
    const result = {
      id: program.id,
      name: program.name,
      nameJa: program.nameJa,
      status: status,
      amountYen: missed.length ? 0 : amount.yen,
      fullAmountYen: amount.yen,
      missed: missed,
      unknown: unknown,
      obligations: program.obligations,
      when: program.when,
    };
    if (!unknown.length && !amount.exact) {
      result.unknown.push("The amount depends on the number of adults and children's ages");
    }
    return result;
  }

  /**
   * Evaluate the household programs for these facts.
   *
   * :param facts: The derived facts.
   * :return: The programs and the totals.
   */
  householdSupport(facts) {
    const programs = this.town.programs
      .filter((program) => program.scope === "household")
      .map((program) => SupportRules.evaluate(program, facts));
    return {
      programs: programs,
      likelyYen: SupportRules.total(programs, ["qualifies"]),
      possibleYen: SupportRules.total(programs, ["qualifies", "might_qualify"]),
    };
  }

  /**
   * Evaluate the house programs for one house.
   *
   * :param facts: The derived facts.
   * :param house: The house from the town's data.
   * :return: The programs and the totals.
   */
  houseSupport(facts, house) {
    const programs = this.town.programs
      .filter((program) => program.scope === "house")
      .map((program) => SupportRules.evaluate(program, facts, house));
    return {
      programs: programs,
      likelyYen: SupportRules.total(programs, ["qualifies"]),
      possibleYen: SupportRules.total(programs, ["qualifies", "might_qualify"]),
    };
  }

  /**
   * Add up the amounts of the programs with one of these statuses.
   *
   * :param programs: Evaluated programs.
   * :param statuses: The statuses to count.
   * :return: The total in yen.
   */
  static total(programs, statuses) {
    return programs
      .filter((program) => statuses.includes(program.status))
      .reduce((sum, program) => sum + program.amountYen, 0);
  }

  /**
   * Work out what a household would pay for one house after the support it likely gets.
   *
   * :param facts: The derived facts.
   * :param house: The house from the town's data.
   * :return: The house's cost, the support it likely gets and what is left to pay.
   */
  costFor(facts, house) {
    const household = this.householdSupport(facts);
    const forHouse = this.houseSupport(facts, house);
    const totalYen = house.priceYen + house.repairsYen;
    const supportYen = household.likelyYen + forHouse.likelyYen;
    return {
      totalYen: totalYen,
      householdSupportYen: household.likelyYen,
      houseSupportYen: forHouse.likelyYen,
      supportYen: supportYen,
      youWouldPayYen: Math.max(0, totalYen - supportYen),
      supportLeftOverYen: Math.max(0, supportYen - totalYen),
      houseSupport: forHouse.programs,
    };
  }

  /**
   * Write a full amount, such as "¥2,400,000".
   *
   * :param amount: The amount in yen.
   * :return: The text.
   */
  static yen(amount) {
    return `¥${Math.round(amount).toLocaleString("en-US")}`;
  }

  /**
   * Say in one line what a household would pay for a house, so an agent can quote it.
   *
   * :param house: The house from the town's data.
   * :param cost: The house's cost from costFor.
   * :return: Such as "KR-18: you would pay ¥2,000,000 (price and repairs ¥5,600,000,
   *   less ¥3,000,000 household support and ¥600,000 house support)".
   */
  static costLine(house, cost) {
    const less = [
      cost.householdSupportYen ? `${SupportRules.yen(cost.householdSupportYen)} household support` : "",
      cost.houseSupportYen ? `${SupportRules.yen(cost.houseSupportYen)} house support` : "",
    ].filter(Boolean);
    const support = less.length ? `, less ${less.join(" and ")}` : ", no support";
    return `${house.id}: you would pay ${SupportRules.yen(cost.youWouldPayYen)} (price and repairs ${SupportRules.yen(cost.totalYen)}${support})`;
  }

  /**
   * Say in one line which household support is likely, how much and on what terms.
   *
   * :param household: The evaluated programs and totals from householdSupport.
   * :return: The amounts with their names, then the terms of each that has some.
   */
  static supportLine(household) {
    const likely = household.programs.filter((program) => program.status === "qualifies" && program.amountYen > 0);
    if (!likely.length) {
      return "Household support ¥0 with these facts.";
    }
    const parts = likely.map((program) => `${program.name} ${SupportRules.yen(program.amountYen)}`);
    const terms = likely
      .filter((program) => program.obligations && program.obligations !== "None.")
      .map((program) => `${program.name}: ${program.obligations}`);
    return [`Household support ${SupportRules.yen(household.likelyYen)}: ${parts.join(", ")}.`, ...terms].join(" ");
  }

  /**
   * Estimate the support for a household, and for one house if it names one.
   *
   * :param facts: The household's facts, each optional.
   * :param houseId: A house id from the town's listing, or null.
   * :return: The programs, the totals, what changes with another work plan, the town's
   *   other benefits, and the house's cost when a house is named; or {ok: false, reason}.
   */
  estimate(facts = {}, houseId = null) {
    const derived = SupportRules.derive(facts);
    const household = this.householdSupport(derived);
    const result = {
      ok: true,
      town: this.town.name,
      supportLine: SupportRules.supportLine(household),
      factsUsed: SupportRules.describeFacts(derived),
      householdPrograms: household.programs,
      likelyTotalYen: household.likelyYen,
      possibleTotalYen: household.possibleYen,
      ifWorkPlanChanges: this.workPlanChanges(facts, household.likelyYen),
      otherBenefits: this.town.benefits,
      note: "Fictional demo town. Real towns' rules and amounts differ: always confirm with the town before you move.",
    };
    if (houseId) {
      const house = this.town.houses.find((entry) => entry.id === houseId);
      if (!house) {
        return {
          ok: false,
          reason: `${this.town.name} has no house ${houseId}. Its houses are ${this.town.houses.map((entry) => entry.id).join(", ")}.`,
        };
      }
      const cost = this.costFor(derived, house);
      result.house = {
        id: house.id,
        title: house.title,
        costLine: SupportRules.costLine(house, cost),
        totalYen: cost.totalYen,
        houseSupport: cost.houseSupport,
        supportYen: cost.supportYen,
        youWouldPayYen: cost.youWouldPayYen,
        supportLeftOverYen: cost.supportLeftOverYen,
      };
    }
    return result;
  }

  /**
   * Work out how the likely household support changes with each other work plan.
   *
   * :param facts: The household's facts.
   * :param likelyYen: The likely household support with the facts as given.
   * :return: One entry per other work plan that changes the total.
   */
  workPlanChanges(facts, likelyYen) {
    const changes = [];
    for (const work of SupportRules.WORK_PLANS) {
      if (work === "undecided" || work === facts.work) {
        continue;
      }
      const other = this.householdSupport(SupportRules.derive({ ...facts, work: work }));
      if (other.likelyYen !== likelyYen) {
        changes.push({
          work: work,
          meaning: SupportRules.WORK_WORDS[work],
          likelyTotalYen: other.likelyYen,
          changeYen: other.likelyYen - likelyYen,
        });
      }
    }
    return changes;
  }

  /**
   * Say in words which facts the estimate used, so a reader can check them.
   *
   * :param facts: The derived facts.
   * :return: A short list of plain phrases.
   */
  static describeFacts(facts) {
    const words = [];
    if (facts.adults !== null) {
      words.push(`${facts.adults} adult${facts.adults === 1 ? "" : "s"}`);
    }
    if (facts.childrenAges !== null) {
      words.push(facts.childrenAges.length ? `children aged ${facts.childrenAges.join(", ")}` : "no children");
    }
    if (facts.yearsIn23Wards !== null) {
      words.push(`${facts.yearsIn23Wards} of the last 10 years in Tokyo's 23 wards`);
    }
    if (facts.livedThereLastYear !== null) {
      words.push(facts.livedThereLastYear ? "including the last year" : "not in the last year");
    }
    if (facts.work !== null) {
      words.push(SupportRules.WORK_WORDS[facts.work]);
    }
    return words;
  }
}
