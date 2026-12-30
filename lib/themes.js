const T = (label, primary, secondary, bg, rgb) => ({label, primary, secondary, bg, glow: `rgba(${rgb}, 0.95)`, soft: `rgba(${rgb}, 0.18)`});

module.exports = {
  THEMES: {
    gold: T('👑 الملكي الذهبي', '#e8c872', '#f6f1e3', '#04060c', '232, 200, 114'),
    emerald: T('🌿 الزمردي', '#5cdbb5', '#f0fbf7', '#02140e', '92, 219, 181'),
    midnight: T('🌌 السماوي الليلي', '#7ad1f5', '#f0f7ff', '#030c1e', '122, 209, 245'),
    minimal: T('⚪ البسيط', '#ffffff', '#e6e6e6', '#000000', '255, 255, 255'),
    rose: T('🌸 الوردي الهادئ', '#f3a6b8', '#fff3f6', '#14060b', '243, 166, 184'),
    sand: T('🏜️ رمال الصحراء', '#e0a96d', '#fbf1e4', '#160d05', '224, 169, 109'),
    violet: T('🔮 البنفسجي', '#b9a2ff', '#f4f1ff', '#0b0618', '185, 162, 255'),
    teal: T('🌊 الفيروزي', '#4fd8e0', '#effcfd', '#021416', '79, 216, 224'),
  },
};
