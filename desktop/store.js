// Small JSON file store in the app's data folder (no extra dependencies).
const fs = require("fs");
const path = require("path");

class Store {
  constructor(file, defaults) {
    this.file = file;
    this.data = { ...defaults };
    try { Object.assign(this.data, JSON.parse(fs.readFileSync(file, "utf8"))); } catch (e) {}
  }
  get(k) { return this.data[k]; }
  set(k, v) { this.data[k] = v; this.save(); }
  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1));
      fs.renameSync(tmp, this.file);
    } catch (e) {}
  }
}
module.exports = Store;
