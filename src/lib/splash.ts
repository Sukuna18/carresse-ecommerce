import devices from "./splash-devices.json";

/**
 * Écrans de lancement iPhone/iPad de l'app installée (générés par
 * scripts/generate-pwa-assets.mjs). Safari ne les télécharge qu'à l'ajout à
 * l'écran d'accueil, jamais pendant la navigation : aucun coût sur les pages.
 */
export function startupImages(kind: "shop" | "admin") {
  return devices.map((device) => ({
    url: `/splash/${kind}-${device.width * device.ratio}x${device.height * device.ratio}.png`,
    media: `(device-width: ${device.width}px) and (device-height: ${device.height}px) and (-webkit-device-pixel-ratio: ${device.ratio}) and (orientation: portrait)`,
  }));
}
