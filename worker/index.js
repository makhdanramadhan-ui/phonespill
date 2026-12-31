import { DurableObject } from "cloudflare:workers";
import { handleRequest } from "./handler.js";
import { queryLeakCheck } from "./leakcheck.js";
import { createQueue } from "./queue.js";

export class LeakCheckQueue extends DurableObject {
  enqueue = createQueue();

  search(query) {
    return this.enqueue(() => queryLeakCheck(query));
  }
}

export default {
  fetch(request, env) {
    return handleRequest(request, {
      limiter: env.LOOKUPS,
      search: (query) => env.LEAKCHECK.getByName("global").search(query),
    });
  },
};
