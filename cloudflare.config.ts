import { bindings, defineConfig, triggers } from "cf/config";
import * as entrypoint from "./src/worker.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    "name": "hope-of-life-international",
    "entrypoint": entrypoint,
    "compatibilityDate": "2026-10-31",
    "assets": {
      "runWorkerFirst": ["/api/*"]
    },
    "env": {
      "ASSETS": bindings.assets(),
      "DB": bindings.d1({
        id: "4f303d5e-a73b-4068-bc6b-2e791d0dc35a"
      }),
      "EMAIL": bindings.sendEmail({
        allowedDestinationAddresses: [
          "savelife130@gmail.com",
          "freebosswilson18@gmail.com"
        ],
        allowedSenderAddresses: ["donations@hopeoflifeinternational.org"]
      }),
      "ADMIN_API_TOKEN": bindings.secret(),
      "PAYPAL_CLIENT_ID": bindings.secret(),
      "PAYPAL_CLIENT_SECRET": bindings.secret(),
      "PAYPAL_ENABLED": bindings.text("false"),
      "STRIPE_PUBLISHABLE_KEY": bindings.text("pk_live_51UWGDPFPeU72NMiJJ18mBgEqoTbbzIYaXjjqHg37L8nfQGGZ7gM9dUBnnxN30FuO0tWR7enffxS8LxogoMTUFjZO00LIoqUbVS"),
      "STRIPE_SECRET_KEY": bindings.secret(),
      "STRIPE_WEBHOOK_SECRET": bindings.secret()
    },
    "observability": {
      "enabled": true,
      "redactQueryString": true,
      "logs": {
        "enabled": true,
        "headSamplingRate": 1
      },
      "traces": {
        "enabled": true,
        "headSamplingRate": 0.01
      }
    },
    "workersDev": false,
    "triggers": [
      triggers.fetch({
        pattern: "hopeoflifeinternational.org/*",
        zone: "hopeoflifeinternational.org"
      }),
      triggers.fetch({
        pattern: "www.hopeoflifeinternational.org/*",
        zone: "hopeoflifeinternational.org"
      })
    ]
  }
});
