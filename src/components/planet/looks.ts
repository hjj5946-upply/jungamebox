import asteroid from "../../assets/planet/asteroid.webp";
import earth from "../../assets/planet/earth.webp";
import jupiter from "../../assets/planet/jupiter.webp";
import mars from "../../assets/planet/mars.webp";
import mercury from "../../assets/planet/mercury.webp";
import moon from "../../assets/planet/moon.webp";
import neptune from "../../assets/planet/neptune.webp";
import saturn from "../../assets/planet/saturn.webp";
import sun from "../../assets/planet/sun.webp";
import venus from "../../assets/planet/venus.webp";

/** 순서는 engine 의 PLANETS. 그림은 tools/planet-render.mjs 로 만든다 */
export const PLANET_IMAGES = [asteroid, moon, mercury, mars, venus, earth, neptune, saturn, jupiter, sun];
/** 합쳐질 때 튀는 빛 */
export const PLANET_COLORS = ["#b08c74", "#d6c78f", "#7fa9c4", "#f0693f", "#ffbf47", "#2f9bff", "#5a5cf0", "#eab765", "#e58a55", "#ffa51f"];
