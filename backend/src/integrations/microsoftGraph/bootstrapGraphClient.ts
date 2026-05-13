import { Client } from "@microsoft/microsoft-graph-client";
import "isomorphic-fetch";

export function createBootstrapGraphClient(accessToken: string): Client {
  return Client.init({
    authProvider: (done) => {
      done(null, accessToken);
    },
    defaultVersion: "v1.0",
  });
}
