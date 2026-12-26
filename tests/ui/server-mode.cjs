// The desktop version of Foundry opens a window. This makes it run as a server instead.
const versions = {...process.versions};
delete versions.electron;
Object.defineProperty(process, "versions", {value: versions});
