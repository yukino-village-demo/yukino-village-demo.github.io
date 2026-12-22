// The consultation request this town shares with Engawa's assistant, through its bridge.
// bridge-actions.js registers it.
//
// A request to the desk is a write, so the runtime runs it in a window on this town's site
// that the visitor sees, not in Engawa's page. The window shows what will be sent, and the
// visitor types their own name and email here. Engawa's chat gets back only what was asked
// and when the desk replies. The reference goes back as private context (sly_data): the
// visitor's chat shows it to them, and no agent sees it.
import { TOWN } from "../js/town-data.js";
import { ConsultStore } from "../js/consult-store.js";
import { ActionSchemas } from "../js/action-schemas.js";

/**
 * Shares one consultation request, made in one call, with the desk form's own rules.
 */
export class ConsultWindow {
  /**
   * The site allowed to open this window: Engawa, as an exact origin. The build writes it.
   */
  static CALLERS = ["https://hidetohiranuma.github.io"];

  /**
   * The visitor's own details, which the agents never see.
   */
  static FIELDS = [
    { name: "name", label: "Your name", type: "text", autocomplete: "name", maxLength: 80, required: true },
    { name: "email", label: "Email for the reply", type: "email", autocomplete: "email", maxLength: 120, required: true },
    { name: "phone", label: "Phone (optional)", type: "tel", autocomplete: "tel", maxLength: 20, required: false },
  ];

  /**
   * Describe the shared request.
   *
   * :return: The action definition.
   */
  static definition() {
    const store = new ConsultStore(TOWN, null);
    return {
      name: "request_consultation",
      description: `Call it only when the visitor asks to contact ${TOWN.desk.name}. A window opens on ${TOWN.name}'s own site, where the visitor checks the request and types their own name and email, so never ask for them. It returns once they have sent or cancelled it there: with ok true, the desk has the request. Returns what was sent and when the desk replies, or ok false with the reason. The reference is not in the result: the visitor's chat shows it to them privately.`,
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: ConsultWindow.CALLERS,
      // The window shows the request and asks the visitor to send or cancel it, so the
      // bridge's generic dialog of the raw arguments is not needed.
      confirmsInWindow: true,
      slyData: {
        writes: ["desk_reference"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["topic", "format"],
        properties: ActionSchemas.consultationProperties(store.houseIds()),
      },
      execute: ConsultWindow.start,
    };
  }

  /**
   * Check the request with the desk's rules, then ask the visitor in this window.
   *
   * :param args: The validated request.
   * :param context: The bridge's call details, with the calling site's origin.
   * :return: A refusal now, or a promise of the result or the visitor's cancel.
   */
  static start(args, context) {
    const store = new ConsultStore(TOWN);
    const problem = store.problem(args);
    if (problem) {
      return { ok: false, reason: problem };
    }
    const state = {
      store: store,
      request: args,
      caller: ConsultWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(ConsultWindow.showForm.bind(null, state));
  }

  /**
   * Show the request and the details form, and wait for the visitor.
   *
   * :param state: The window's state.
   * :param resolve: Resolves the action with its result.
   */
  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = `${TOWN.desk.name} · ${TOWN.name}`;
    document.documentElement.lang = "en";
    ConsultWindow.addStyles();
    document.body.className = "consult-window";
    document.body.style.setProperty("--accent", TOWN.theme.accent);
    document.body.style.setProperty("--accent-dark", TOWN.theme.accentDark);
    document.body.style.setProperty("--tint", TOWN.theme.tint);
    document.body.style.setProperty("--scene", `url("${new URL("../img/hero.svg", import.meta.url).href}")`);
    const box = ConsultWindow.element("main", "");
    box.append(ConsultWindow.intro(state), ConsultWindow.summaryCard(state), ConsultWindow.form(state, box));
    document.body.append(ConsultWindow.header(), box);
    state.form.elements.name.focus();
  }

  /**
   * Add the town's stylesheet and fonts to the window.
   */
  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    const icon = document.createElement("link");
    icon.rel = "icon";
    icon.href = new URL("../favicon.svg", import.meta.url).href;
    document.head.append(sheet, icon);
  }

  /**
   * The town's header, so the visitor sees whose window this is.
   *
   * :return: The header element.
   */
  static header() {
    const header = ConsultWindow.element("header", "", "window-top");
    const crest = document.createElement("img");
    crest.src = new URL("../favicon.svg", import.meta.url).href;
    crest.alt = "";
    crest.width = 36;
    crest.height = 36;
    const name = ConsultWindow.element("span", "", "brand");
    name.append(ConsultWindow.element("span", TOWN.nameJa, "ja"), ConsultWindow.element("span", ` ${TOWN.name}`));
    header.append(crest, name, ConsultWindow.element("span", "Fictional demo town", "badge"));
    return header;
  }

  /**
   * Say which site asked for this, and where the visitor's details go.
   *
   * :param state: The window's state, with the caller's host.
   * :return: The intro section.
   */
  static intro(state) {
    const intro = ConsultWindow.element("section", "", "intro");
    intro.append(
      ConsultWindow.element("p", "You are on the town's own site", "place"),
      ConsultWindow.element("h1", `Talk to ${TOWN.desk.name}`),
      ConsultWindow.element("p", `The assistant on ${state.caller} asked us to open this for you. Type your details here, not in the chat. When you send, its chat gets the topic and the reply time, never your details.`),
    );
    return intro;
  }

  /**
   * Show what will be sent, with an option to leave out the household's situation.
   *
   * :param state: The window's state.
   * :return: The summary section.
   */
  static summaryCard(state) {
    const card = ConsultWindow.element("section", "", "panel summary");
    card.setAttribute("aria-label", "What the desk will get");
    card.append(ConsultWindow.element("h2", "What the desk will get"));
    const list = document.createElement("dl");
    for (const [label, value] of state.store.summaryLines(state.request)) {
      list.append(ConsultWindow.element("dt", label), ConsultWindow.element("dd", value));
    }
    if (state.request.question) {
      list.append(ConsultWindow.element("dt", "Question"), ConsultWindow.element("dd", state.request.question));
    }
    card.append(list);
    if (state.request.situation) {
      const label = ConsultWindow.element("label", "", "check");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = true;
      box.name = "includeSituation";
      state.includeSituation = box;
      label.append(box, ConsultWindow.element("span", `Also share my situation: ${state.request.situation}`));
      card.append(label);
    }
    return card;
  }

  /**
   * Make the details form, with Send and Cancel.
   *
   * :param state: The window's state. The form and its error lines are stored on it.
   * :param box: The window's content, replaced once the visitor sends or cancels.
   * :return: The form.
   */
  static form(state, box) {
    const form = ConsultWindow.element("form", "", "panel");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    const fieldset = document.createElement("fieldset");
    fieldset.append(ConsultWindow.element("legend", "Your details, for the desk only"));
    for (const field of ConsultWindow.FIELDS) {
      fieldset.append(ConsultWindow.field(state, field));
    }
    const send = ConsultWindow.element("button", `Send to ${TOWN.desk.name}`, "primary");
    send.type = "submit";
    const cancel = ConsultWindow.element("button", "Cancel", "secondary");
    cancel.type = "button";
    const actions = ConsultWindow.element("div", "", "actions");
    actions.append(send, cancel);
    form.append(fieldset, ConsultWindow.element("p", "Demo: this town has no server. Your request stays in this browser, in the town page's desk inbox, so you can see what the desk would get.", "fineprint"), actions);
    form.addEventListener("submit", ConsultWindow.submit.bind(null, state, box));
    cancel.addEventListener("click", ConsultWindow.cancel.bind(null, state, box));
    return form;
  }

  /**
   * Make one labelled input with its error line.
   *
   * :param state: The window's state.
   * :param field: The field from FIELDS.
   * :return: The field's wrapper.
   */
  static field(state, field) {
    const id = `consult-${field.name}`;
    const wrap = ConsultWindow.element("div", "", "field");
    const label = ConsultWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = field.required;
    const message = ConsultWindow.element("p", "", "field-error");
    message.id = `${id}-error`;
    message.hidden = true;
    state.messages[field.name] = message;
    input.setAttribute("aria-describedby", message.id);
    wrap.append(label, input, message);
    return wrap;
  }

  /**
   * Check the details with the desk's rules, and send the request when they pass.
   *
   * :param state: The window's state.
   * :param box: The window's content.
   * :param event: The submit event.
   */
  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) {
      return;
    }
    const details = {};
    for (const field of ConsultWindow.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    const errors = ConsultStore.detailErrors(details);
    let first = null;
    for (const [name, message] of Object.entries(state.messages)) {
      message.textContent = errors[name] || "";
      message.hidden = !errors[name];
      state.form.elements[name].setAttribute("aria-invalid", errors[name] ? "true" : "false");
      if (errors[name] && !first) {
        first = state.form.elements[name];
      }
    }
    if (first) {
      first.focus();
      return;
    }
    const request = { ...state.request };
    if (state.includeSituation && !state.includeSituation.checked) {
      delete request.situation;
    }
    const done = state.store.submit(request, details, `Engawa (${state.caller})`);
    state.done = true;
    box.replaceChildren(ConsultWindow.confirmation(state, done));
    state.resolve({
      ok: true,
      sent: done.summary,
      situationShared: Boolean(request.situation),
      note: "Sent. The visitor typed their details in the town's window, which has now closed. Their reference is shown to them privately.",
      sly_data: { desk_reference: done.reference },
    });
  }

  /**
   * Show the result in this window.
   *
   * :param state: The window's state.
   * :param done: The store's result.
   * :return: The confirmation section.
   */
  static confirmation(state, done) {
    const box = ConsultWindow.element("section", "", "panel confirmation");
    box.append(
      ConsultWindow.element("h2", "Sent to the desk"),
      ConsultWindow.element("p", "Your reference", "place"),
      ConsultWindow.element("p", done.reference, "reference"),
      ConsultWindow.element("p", done.summary),
      ConsultWindow.element("p", `This window closes now. The chat on ${state.caller} shows the reference to you too.`),
    );
    return box;
  }

  /**
   * End without sending, after the visitor clicks Cancel.
   *
   * :param state: The window's state.
   * :param box: The window's content.
   */
  static cancel(state, box) {
    if (state.done) {
      return;
    }
    state.done = true;
    const notice = ConsultWindow.element("section", "", "panel");
    notice.append(
      ConsultWindow.element("h2", "Not sent"),
      ConsultWindow.element("p", `Nothing was sent. This window closes now, and the chat on ${state.caller} carries on.`),
    );
    box.replaceChildren(notice);
    state.resolve({ ok: false, reason: "The visitor cancelled in the town's window. Nothing was sent." });
  }

  /**
   * The host of the calling site, for the window's text.
   *
   * :param origin: The caller's origin from the bridge, if any.
   * :return: The host, or "another site".
   */
  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "another site";
    }
  }

  /**
   * Make an element with text and an optional class.
   *
   * :param tag: The tag name.
   * :param text: The text.
   * :param className: The class, or "" for none.
   * :return: The element.
   */
  static element(tag, text, className = "") {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) {
      element.className = className;
    }
    return element;
  }
}
