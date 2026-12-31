// Only accept connections from this computer.
const net = require("node:net");
const listen = net.Server.prototype.listen;
net.Server.prototype.listen = function (port, ...rest) {
  if (!Number.isInteger(Number(port))) return listen.call(this, port, ...rest);
  const callback = rest.find((argument) => typeof argument === "function");
  return listen.call(this, {port: Number(port), host: "127.0.0.1"}, callback);
};
