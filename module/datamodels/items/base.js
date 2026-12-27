export class BaseItemData extends foundry.abstract.TypeDataModel {

  static defineSchema() {
    const fields = foundry.data.fields;
    return {
      version: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 2 }),
      description: new fields.HTMLField({ required: false, textSearch: true }),
      archived: new fields.BooleanField({ required: true, initial: false }),
      favorite: new fields.BooleanField({ required: true, initial: false }),
    }
  }

  // Old worlds can have a text such as "Medium" as the level of equipment. Foundry wouldn't show these items at all.
  static migrateData(source, ...options) {
    const isNumber = this.schema.getField("basic.level") instanceof foundry.data.fields.NumberField;
    if (isNumber && source.basic?.level && isNaN(source.basic.level)) source.basic.level = null;
    return super.migrateData(source, ...options);
  }
}
