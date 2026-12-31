import {isNewCypher} from "./rules-edition.js";

/**
 * Descriptions can have a text for each rules edition: @NewCypher[inflicts a major wound]{deals 8 points of damage}
 * shows the first part with the new Cypher, and the second part with the classic rules.
 */
export function registerEditionText() {
  CONFIG.TextEditor.enrichers.push({
    pattern: /@NewCypher\[([^\]]*)\]\{([^}]*)\}/g,
    enricher: ([, newCypher, classic]) => {
      const text = document.createElement("span");
      text.textContent = isNewCypher() ? newCypher : classic;
      return text;
    }
  });
}
