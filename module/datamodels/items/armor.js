import {PricedItemData} from './priceditem.js';

const shieldWounds = (max) => {
  const fields = foundry.data.fields;
  return new fields.SchemaField({
    value: new fields.NumberField({ integer: true, nullable: false, initial: 0, min: 0 }),
    max: new fields.NumberField({ integer: true, nullable: false, initial: max, min: 0 })
  });
};

export class ArmorData extends PricedItemData {
  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      ...super.defineSchema(),
      basic: new fields.SchemaField({
        type: new fields.StringField({ initial: "light armor" }),
        rating: new fields.NumberField({ integer: true, initial: 0 }),
        cost: new fields.NumberField({ integer: true, initial: 0 }),  // speed cost
        freelyUsed: new fields.BooleanField({ initial: true }),  // new Cypher
        notes: new fields.StringField(),
      }),
      shield: new fields.SchemaField({  // new Cypher, only used if the type is "shield"
        minor: shieldWounds(3),
        moderate: shieldWounds(2),
        major: shieldWounds(1)
      }),
      settings: new fields.SchemaField({
        general: new fields.SchemaField({
          unmaskedForm: new fields.StringField({ initial: "Mask" })
        })
      }),
      active: new fields.BooleanField({ initial: true })
    }
  }
}
