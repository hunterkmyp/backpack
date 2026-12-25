// games/backpack.js — 배낭 결투단 (인벤토리 관리형 오토배틀러 · 백팩 배틀즈 스타일)
// 오프라인 단일 파일: 2D 격자 가방 확장 · 회전 배치 · 별(★) 인접 시너지 · 황금 실선 조합 · 희망 태그 & 제련 모루 · 실시간 스태미나 전투 & 기여도 미터기 · Web Audio 합성 효과음 & 배경음 3곡
"use strict";
(function () {
    const BASE = typeof document !== "undefined" && document.currentScript ? document.currentScript.src.replace(/[^/]*$/, "") : "games/"; // 이 파일이 있는 폴더
    const W = 960, H = 600;
    const GW = 9, GH = 7, CELL = 42, GX = 32, GY = 96; // 메인 가방 9x7 격자 (378x294)
    const SAVE_KEY = "game.backpack.save";
    const GHOST_KEY = "game.backpack.ghosts";
    const OPT_KEY = "game.backpack.opts";
    const CODEX_KEY = "game.backpack.codex";
    const HOF_KEY = "game.backpack.hof";

    // 등급 색상
    const RARITY = {
        common:    { name: "일반", col: "#c7c1d8", bg: "#2b2738", edge: "#6b6382", w: 50 },
        uncommon:  { name: "고급", col: "#6fe39b", bg: "#1f352c", edge: "#3ea868", w: 30 },
        rare:      { name: "희귀", col: "#6eb8ff", bg: "#1e2e45", edge: "#3c82cc", w: 14 },
        epic:      { name: "영웅", col: "#c58aff", bg: "#312247", edge: "#8d52cc", w: 5 },
        legendary: { name: "전설", col: "#ffd66b", bg: "#3f311c", edge: "#d99b26", w: 1 },
    };

    const TAG_INFO = {
        weapon:  { name: "무기", icon: "⚔", col: "#ff7a8a" },
        armor:   { name: "방어", icon: "🛡", col: "#7cb8ff" },
        alchemy: { name: "연금", icon: "🧪", col: "#6fe39b" },
        nature:  { name: "자연", icon: "🌿", col: "#a8e870" },
        fire:    { name: "화염", icon: "🔥", col: "#ff9e5e" },
        magic:   { name: "마도", icon: "✦", col: "#c58aff" },
        relic:   { name: "유물", icon: "👑", col: "#ffd66b" },
        bag:     { name: "가방", icon: "🎒", col: "#dfb07c" },
    };

    // 직업 4종 + 5라운드 전직 유물 2종씩 + 전투 중 전술 개입 스킬(전투당 1회, Space)
    const CLASSES = [
        {
            id: "ranger",
            name: "숲지기",
            sub: "치명타 · 행운 · 가시",
            col: "#6fe39b",
            desc: "사냥꾼 배낭 안의 무기는 치명타율 +12%. 행운과 빠른 연타 무기로 적을 제압합니다.",
            startBag: "bag_ranger",
            extraBag: "bag_leather",
            startItems: ["wooden_sword", "acorn_collar"],
            relics: ["relic_sniper", "relic_bramble"],
            tactic: { name: "매의 일제사격", desc: "즉시 행운 +3, 스태미나 +2.5 회복 및 모든 무기 쿨타임 45% 가속 (1회)" },
        },
        {
            id: "alchemist",
            name: "연금술사",
            sub: "독 · 회복 · 물약 연쇄",
            col: "#b88cff",
            desc: "약초 가방 안의 연금/자연 아이템 속도 +15%. 맹독과 재생으로 장기전을 지배합니다.",
            startBag: "bag_alchemist",
            extraBag: "bag_leather",
            startItems: ["pestle", "herb_pouch"],
            relics: ["relic_plague", "relic_philosopher"],
            tactic: { name: "비상 영약 투척", desc: "즉시 체력 18 회복, 내 독 3 정화 및 적에게 독 +4 부여 (1회)" },
        },
        {
            id: "pyro",
            name: "화염술사",
            sub: "열기 가속 · 화상 · 마나",
            col: "#ff945e",
            desc: "화로 가방 안의 화염/마도 아이템 발동 시 35% 확률로 열기 +1. 열기로 속도를 폭주시킵니다.",
            startBag: "bag_pyro",
            extraBag: "bag_leather",
            startItems: ["fire_wand", "coal"],
            relics: ["relic_solaris", "relic_astral"],
            tactic: { name: "과열 폭발", desc: "즉시 열기 +3, 마나 +2 획득 및 적에게 (7 + 열기×1.4) 화염 피해 (1회)" },
        },
        {
            id: "berserker",
            name: "강철전사",
            sub: "방어 · 분노(힘) · 중무기",
            col: "#ff6b81",
            desc: "전쟁모루 배낭 안의 무기는 피해 +2, 방어구는 시작 방어 +4. 체력이 50% 이하가 되면 광전사의 힘(+3)이 깨어납니다!",
            startBag: "bag_berserker",
            extraBag: "bag_leather",
            startItems: ["warhammer", "leather_cap"],
            relics: ["relic_bloodrage", "relic_bastion"],
            tactic: { name: "강철의 포효", desc: "즉시 방어도 +16, 힘 +2, 스태미나 +2.0 획득 (1회)" },
        },
    ];

    // 아이템 및 가방 데이터베이스 (총 36종: 가방 6종 + 일반/고급/희귀/영웅/조합전설 30종)
    // cells: 기본 회전(0) 점유 칸 [dx,dy], stars: 시너지 대상 상대 오프셋 [dx,dy]
    const ITEMS = {
        // ---------------- 가방 6종 (isBag: true) ----------------
        bag_leather: {
            id: "bag_leather", name: "가죽 가방", isBag: true, tags: ["bag"], rarity: "common", cost: 4,
            cells: [[0,0],[1,0],[0,1],[1,1]], bagCol: "#78533a", bagEdge: "#a87956",
            desc: "기본 4칸(2×2) 가방입니다. 아이템을 담을 공간을 넓혀 줍니다.",
        },
        bag_pouch: {
            id: "bag_pouch", name: "작은 주머니", isBag: true, tags: ["bag"], rarity: "common", cost: 2,
            cells: [[0,0],[0,1]], bagCol: "#6d4c3d", bagEdge: "#9c705a",
            desc: "빈틈을 메우기 좋은 2칸(1×2) 보조 주머니입니다.",
        },
        bag_stamina: {
            id: "bag_stamina", name: "활력 허리띠", isBag: true, tags: ["bag"], rarity: "uncommon", cost: 5,
            cells: [[0,0],[1,0],[2,0]], bagCol: "#3c5e4b", bagEdge: "#68a883",
            bagBonus: { maxStamina: 0.8 },
            desc: "3칸 가방. 장착 시 최대 스태미나가 +0.8 증가합니다.",
        },
        bag_mana: {
            id: "bag_mana", name: "룬 도관 가방", isBag: true, tags: ["bag", "magic"], rarity: "rare", cost: 6,
            cells: [[0,0],[1,0],[1,1]], bagCol: "#2b3f66", bagEdge: "#62b6ff",
            bagBonus: { conduit: true, startMana: 2 },
            desc: "L자 3칸 마나 도관 가방. 전투 시작 시 마나 +2, 내부 아이템 발동 속도가 +12% 빨라집니다.",
        },
        bag_ranger: {
            id: "bag_ranger", name: "사냥꾼 배낭", isBag: true, tags: ["bag"], rarity: "rare", cost: 6, shopHidden: true,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], bagCol: "#2d4f38", bagEdge: "#68c987",
            bagBonus: { critBonus: 12 },
            desc: "숲지기 전용 6칸 배낭. 이 안의 무기는 치명타율이 +12% 오릅니다.",
        },
        bag_alchemist: {
            id: "bag_alchemist", name: "약초사 가방", isBag: true, tags: ["bag"], rarity: "rare", cost: 6, shopHidden: true,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], bagCol: "#3f2e56", bagEdge: "#a77ee8",
            bagBonus: { alchHaste: 15 },
            desc: "연금술사 전용 6칸 가방. 이 안의 연금·자연 아이템 속도가 +15% 빨라집니다.",
        },
        bag_pyro: {
            id: "bag_pyro", name: "화로 배낭", isBag: true, tags: ["bag"], rarity: "rare", cost: 6, shopHidden: true,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], bagCol: "#592b28", bagEdge: "#f07b54",
            bagBonus: { pyroHeat: 35 },
            desc: "화염술사 전용 6칸 배낭. 이 안의 화염·마도 아이템이 발동할 때 35% 확률로 열기 +1을 얻습니다.",
        },
        bag_berserker: {
            id: "bag_berserker", name: "전쟁모루 배낭", isBag: true, tags: ["bag"], rarity: "rare", cost: 6, shopHidden: true,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], bagCol: "#4f2531", bagEdge: "#ff6b81",
            bagBonus: { berserkForge: true },
            desc: "강철전사 전용 6칸 배낭. 내부 무기는 기본 피해 +2, 방어구는 시작 방어도 +4를 얻습니다.",
        },
        bag_potion_belt: {
            id: "bag_potion_belt", name: "연금 허리띠", isBag: true, tags: ["bag", "alchemy"], rarity: "uncommon", cost: 4,
            cells: [[0,0],[1,0]], bagCol: "#2b4d47", bagEdge: "#62e3c8",
            bagBonus: { potionExtraHeal: 6 },
            desc: "2칸 특수 벨트. 이 안의 물약·연금 아이템이 체력을 회복할 때 회복량이 +4 증가합니다.",
        },

        // ---------------- 무기 (Weapon) ----------------
        wooden_sword: {
            id: "wooden_sword", name: "참나무 검", tags: ["weapon"], rarity: "common", cost: 3,
            cells: [[0,0],[0,1]], stars: [[1,0],[1,1]], starTag: "weapon",
            cd: 1.7, stam: 1.0, dmg: [5, 7], acc: 90,
            synergyDesc: "★ 인접 무기마다 피해 +1",
            desc: "가볍고 다루기 쉬운 기본 검입니다. 숫돌과 합쳐 강철검으로 단련할 수 있습니다.",
        },
        dagger: {
            id: "dagger", name: "재빠른 단검", tags: ["weapon"], rarity: "common", cost: 4,
            cells: [[0,0]], stars: [[0,-1],[0,1],[-1,0],[1,0]], starTag: "weapon",
            cd: 2.1, stam: 0.0, dmg: [3, 5], acc: 95, crit: 10,
            synergyDesc: "★ 인접 무기마다 속도 +8%",
            desc: "스태미나를 소모하지 않는 보조 단검입니다. 독병과 조합해 맹독 단검을 만들 수 있습니다.",
        },
        shortbow: {
            id: "shortbow", name: "사냥용 단궁", tags: ["weapon", "nature"], rarity: "uncommon", cost: 6,
            cells: [[0,0],[0,1],[1,1]], stars: [[1,0],[2,1]], starTag: "nature",
            cd: 1.75, stam: 1.0, dmg: [8, 11], acc: 88, crit: 15,
            onHit: { luckChance: 35, luck: 1 },
            synergyDesc: "★ 자연 아이템당 치명타율 +10%",
            desc: "L자 형태의 활. 적중 시 35% 확률로 행운 +1을 얻습니다.",
        },
        battle_axe: {
            id: "battle_axe", name: "양날 도끼", tags: ["weapon"], rarity: "rare", cost: 7,
            cells: [[0,0],[1,0],[0,1]], stars: [[1,1],[-1,0]], starTag: "armor",
            cd: 2.4, stam: 1.4, dmg: [13, 18], acc: 85, scaleEmpower: 2,
            synergyDesc: "★ 방어 아이템당 기본 피해 +2",
            desc: "힘(💢) 효과를 2배로 받는 묵직한 도끼입니다.",
        },
        pestle: {
            id: "pestle", name: "약연 막자", tags: ["weapon", "alchemy"], rarity: "common", cost: 3,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "alchemy",
            cd: 1.8, stam: 0.8, dmg: [3, 5], acc: 92,
            onHit: { poison: 1 },
            synergyDesc: "★ 연금 아이템당 적중 시 회복 +1",
            desc: "적중할 때마다 독 +1을 묻히고, 주변 연금 재료만큼 체력을 회복합니다.",
        },
        fire_wand: {
            id: "fire_wand", name: "불꽃 마법봉", tags: ["weapon", "fire", "magic"], rarity: "common", cost: 4,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "fire",
            cd: 1.9, stam: 0.7, dmg: [4, 6], acc: 92,
            onHit: { heat: 1, manaSpend: 1, manaBonusDmg: 4 },
            synergyDesc: "★ 화염 아이템당 피해 +2",
            desc: "공격할 때마다 열기 +1을 얻습니다. 마나가 1 이상이면 소모해 피해 +4!",
        },
        spear: {
            id: "spear", name: "관통 미늘창", tags: ["weapon"], rarity: "rare", cost: 7,
            cells: [[0,0],[0,1],[0,2]], stars: [[0,-1]], starTag: "any",
            cd: 2.0, stam: 1.3, dmg: [8, 12], acc: 92, stripBlock: 6,
            synergyDesc: "★ 창끝(위 칸)이 비어 있으면 적 방어도 6 추가 파괴",
            desc: "적의 방어도를 부수는 긴 창입니다.",
        },
        thorn_whip: {
            id: "thorn_whip", name: "가시 덩굴채찍", tags: ["weapon", "nature"], rarity: "epic", cost: 8,
            cells: [[0,0],[1,0],[1,1]], stars: [[0,1],[2,0],[2,1]], starTag: "nature",
            cd: 2.1, stam: 1.3, dmg: [7, 10], acc: 90,
            onHit: { thorns: 1, scaleThorns: 1 },
            synergyDesc: "★ 자연 아이템당 전투 시작 가시 +1",
            desc: "내 가시(🛡) 수치만큼 추가 피해를 입히고 공격할 때마다 가시 +1을 얻습니다.",
        },

        // ---------------- 방어 (Armor) ----------------
        buckler: {
            id: "buckler", name: "떡갈나무 방패", tags: ["armor"], rarity: "common", cost: 4,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[-1,0],[-1,1],[2,0],[2,1]], starTag: "armor",
            cd: 2.3, block: 9, startBlock: 11, stamDrainEnemy: 0.35,
            synergyDesc: "★ 방어 아이템당 획득 방어도 +4",
            desc: "전투 시작 시 방어도 +11, 주기적으로 방어도를 올리고 적 스태미나를 깎습니다.",
        },
        leather_cap: {
            id: "leather_cap", name: "가죽 투구", tags: ["armor"], rarity: "common", cost: 3,
            cells: [[0,0],[1,0]], stars: [[0,1],[1,1]], starTag: "armor",
            cd: 2.7, block: 7, startBlock: 9, dmgReducePct: 12,
            synergyDesc: "★ 아래쪽 방어 아이템당 시작 방어도 +5",
            desc: "받는 치명타·직격 피해를 12% 완화하고 꾸준히 방어도를 보충합니다.",
        },
        chainmail: {
            id: "chainmail", name: "사슬 갑옷", tags: ["armor"], rarity: "rare", cost: 7,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], stars: [[-1,1],[2,1]], starTag: "armor",
            cd: 2.8, block: 15, startBlock: 26,
            synergyDesc: "★ 양옆 방어구마다 매 발동 방어도 +4 및 가시 +1",
            desc: "든든한 6칸 중갑옷. 초반 폭딜을 안정적으로 버텨 줍니다.",
        },
        spiked_collar: {
            id: "spiked_collar", name: "철가시 견갑", tags: ["armor", "nature"], rarity: "uncommon", cost: 5,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1],[0,1],[1,1]], starTag: "weapon",
            startThorns: 2, startBlock: 5, cd: 3.2, thornsGain: 1,
            synergyDesc: "★ 인접 무기에 기본 피해 +1 부여",
            desc: "전투 시작 시 가시 +2, 방어도 +5. 근접 공격하는 적에게 반사 피해를 줍니다.",
        },

        // ---------------- 자연 & 음식 (Nature) ----------------
        banana: {
            id: "banana", name: "노란 바나나", tags: ["nature"], rarity: "common", cost: 3,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1],[0,1],[1,1]], starTag: "nature",
            cd: 3.2, heal: 4, stamGain: 0.85,
            synergyDesc: "★ 다른 자연 아이템당 속도 +10%",
            desc: "주기적으로 체력 4와 스태미나 0.85를 회복해 무기 지침을 막아 줍니다.",
        },
        garlic: {
            id: "garlic", name: "은빛 마늘", tags: ["nature", "alchemy"], rarity: "common", cost: 2,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "nature",
            cd: 2.8, block: 3, stripVamp: 1,
            synergyDesc: "★ 자연 아이템당 추가 방어도 +1 및 회복 +1",
            desc: "1칸 알짜 보조 재료. 방어도를 채우고 적의 버프를 억제합니다.",
        },
        acorn_collar: {
            id: "acorn_collar", name: "행운 도토리", tags: ["nature"], rarity: "common", cost: 3,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "weapon",
            startLuck: 2, cd: 3.6, luckGain: 1,
            synergyDesc: "★ 인접 무기마다 치명타율 +5% (내 행운 1당 추가 +4%)",
            desc: "전투 시작 시 행운 +2. 행운은 명중률과 치명타율을 크게 높여 줍니다.",
        },
        herb_pouch: {
            id: "herb_pouch", name: "푸른 약초단", tags: ["nature", "alchemy"], rarity: "common", cost: 3,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "alchemy",
            startRegen: 2, cd: 3.4, heal: 4, cleanse: 1,
            synergyDesc: "★ 연금 아이템당 시작 재생 +1",
            desc: "전투 시작 시 재생 +2를 얻고 주기적으로 디버프 1개를 정화합니다.",
        },
        clover_charm: {
            id: "clover_charm", name: "황금 네잎클로버", tags: ["nature", "magic"], rarity: "rare", cost: 6,
            cells: [[0,0]], stars: [[-1,-1],[1,-1],[-1,1],[1,1]], starTag: "any",
            startLuck: 3, cd: 3.0, luckGain: 1, empowerIfLuck5: 1,
            synergyDesc: "★ 대각선 4칸에 아이템이 있을 때마다 시작 행운 +1 (행운 5↑ 시 힘 +1)",
            desc: "행운 빌드의 핵심 부적입니다.",
        },

        // ---------------- 연금 & 물약 (Alchemy) ----------------
        health_potion: {
            id: "health_potion", name: "생명력 물약", tags: ["alchemy"], rarity: "common", cost: 4,
            cells: [[0,0],[0,1]], stars: [[0,-1],[0,2]], starTag: "alchemy",
            uses: 1, triggerHpPct: 55, heal: 18, cleanse: 2,
            synergyDesc: "★ 위/아래 물약과 맞닿으면 회복량 +6",
            desc: "체력이 55% 이하로 떨어지면 즉시 마셔 체력 18을 회복하고 독·화상을 2 씻어냅니다. 약초단과 조합 가능!",
        },
        poison_flask: {
            id: "poison_flask", name: "맹독 플라스크", tags: ["alchemy"], rarity: "uncommon", cost: 5,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "weapon",
            cd: 3.0, inflictPoison: 2,
            synergyDesc: "★ 인접 무기가 공격할 때 30% 확률로 독 +1 추가",
            desc: "적에게 꾸준히 독을 쌓습니다. 단검과 조합하면 맹독 단검이 됩니다.",
        },
        stamina_potion: {
            id: "stamina_potion", name: "질풍 물약", tags: ["alchemy"], rarity: "uncommon", cost: 4,
            cells: [[0,0]], stars: [[-1,0],[1,0]], starTag: "weapon",
            uses: 2, triggerStamLow: 0.7, stamGain: 2.2, empowerGain: 1,
            synergyDesc: "★ 양옆 무기의 스태미나 소모 -10%",
            desc: "스태미나가 바닥날 때 자동으로 마셔 스태미나 2.2와 힘 +1을 얻습니다(2회 사용).",
        },
        cauldron: {
            id: "cauldron", name: "마녀의 가마솥", tags: ["alchemy", "magic"], rarity: "epic", cost: 8,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[0,-1],[1,-1],[-1,0],[2,0],[0,2],[1,2]], starTag: "alchemy",
            cd: 2.75, heal: 5, inflictPoison: 2, manaGain: 1,
            synergyDesc: "★ 주변 연금 아이템 1개당 속도 +12% 및 독/회복 +1",
            desc: "주변의 약초와 물약을 끓여 독·회복·마나를 동시에 뿜어내는 연금 핵심 코어입니다.",
        },

        // ---------------- 화염 & 마도 & 강화 재료 ----------------
        whetstone: {
            id: "whetstone", name: "장인의 숫돌", tags: ["weapon"], rarity: "common", cost: 3,
            cells: [[0,0]], stars: [[0,-1],[0,1],[-1,0],[1,0]], starTag: "weapon",
            buffAdjWeaponDmg: 2,
            synergyDesc: "★ 맞닿은 모든 무기의 기본 피해 +2",
            desc: "무기 옆에 붙이기만 해도 날을 세워 줍니다. 참나무 검과 합쳐 강철 장검을 제작합니다!",
        },
        coal: {
            id: "coal", name: "타오르는 석탄", tags: ["fire"], rarity: "common", cost: 2,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "any",
            startHeat: 1, cd: 3.5, heatGain: 1, block: 2,
            synergyDesc: "★ 인접 무기면 피해 +1, 방어구면 시작 방어 +4",
            desc: "작지만 강력한 열기 공급원. 강철 장검이나 떡갈나무 방패와 조합해 화염 장비를 만듭니다!",
        },
        mana_orb: {
            id: "mana_orb", name: "푸른 마나구슬", tags: ["magic"], rarity: "uncommon", cost: 5,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "magic",
            startMana: 3, cd: 2.6, manaGain: 2, manaBurstAt10: true,
            synergyDesc: "★ 인접 아이템 발동 시 35% 확률로 마나 +1, 마나 10 도달 시 전체 버프 폭발",
            desc: "마나 회로의 심장. 참나무 검/강철검 등 다양한 마법 조합의 핵심 재료입니다.",
        },
        flame_tome: {
            id: "flame_tome", name: "홍련의 마도서", tags: ["fire", "magic"], rarity: "rare", cost: 7,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[-1,0],[2,0],[-1,1],[2,1]], starTag: "fire",
            cd: 2.5, manaCost: 2, dmg: [9, 13], acc: 96, onHit: { heat: 2 },
            synergyDesc: "★ 화염 아이템당 피해 +3 및 시작 열기 +1",
            desc: "스태미나 대신 마나 2를 사용해 불기둥을 쏩니다(마나 부족 시 절반 위력 + 마나 1 충전).",
        },
        phoenix_feather: {
            id: "phoenix_feather", name: "불사조 깃털", tags: ["fire", "magic"], rarity: "epic", cost: 9,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "fire",
            startHeat: 1, revivePct: 32, cd: 3.0, heal: 4, heatGain: 1,
            synergyDesc: "★ 전투 중 체력이 0이 될 때 1회 체력 32%로 부활하고 열기 +5 폭발!",
            desc: "패배 직전 전세를 뒤집는 전설적인 불사조의 깃털입니다.",
        },

        // ---------------- 조합 전용 상위 장비 (crafted: true, 상점 미등장) ----------------
        hero_sword: {
            id: "hero_sword", name: "강철 영웅검", tags: ["weapon"], rarity: "uncommon", cost: 7, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[0,2]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "weapon",
            cd: 1.35, stam: 0.9, dmg: [9, 13], acc: 96, crit: 18, buffAdjWeaponDmg: 2,
            synergyDesc: "★ 인접 무기마다 피해 +2 부여 및 본인 피해 +1",
            desc: "[조합: 참나무 검 + 장인의 숫돌] 예리하게 벼려낸 장검. 석탄이나 마나구슬로 한 번 더 진화합니다!",
        },
        poison_dagger: {
            id: "poison_dagger", name: "맹독 암살검", tags: ["weapon", "alchemy"], rarity: "rare", cost: 9, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "alchemy",
            cd: 1.75, stam: 0.0, dmg: [5, 8], acc: 97, crit: 18,
            onHit: { poison: 2, bonusVsPoisonPct: 50 },
            synergyDesc: "★ 스태미나 0 소모 · 적중 시 독 +2 및 적 독 수치의 50%만큼 추가 피해!",
            desc: "[조합: 재빠른 단검 + 맹독 플라스크] 독이 쌓일수록 치명적인 피해를 주는 암살 무기입니다.",
        },
        sun_shield: {
            id: "sun_shield", name: "태양열 방패", tags: ["armor", "fire"], rarity: "rare", cost: 9, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[-1,0],[2,0],[-1,1],[2,1]], starTag: "fire",
            cd: 2.6, block: 10, startBlock: 10, startHeat: 1, heatGain: 1, reflectFire: 2,
            synergyDesc: "★ 피격 시 적에게 화염 반사 2 + 발동마다 방어도 10 & 열기 +1",
            desc: "[조합: 떡갈나무 방패 + 타오르는 석탄] 공격을 막아내며 뜨거운 열기를 뿜어냅니다.",
        },
        greater_elixir: {
            id: "greater_elixir", name: "생명의 영약", tags: ["alchemy", "nature"], rarity: "rare", cost: 8, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "any",
            uses: 2, triggerHpPct: 62, heal: 22, regenGain: 3, cleanse: 3, empowerGain: 1,
            synergyDesc: "★ 2회까지 발동! 체력 22 회복 + 재생 3 + 힘 1 + 디버프 3 정화",
            desc: "[조합: 생명력 물약 + 푸른 약초단] 위기에서 두 번이나 생명을 구원하는 최고급 영약입니다.",
        },
        inferno_blade: {
            id: "inferno_blade", name: "염화의 마검", tags: ["weapon", "fire"], rarity: "legendary", cost: 13, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[0,2]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "fire",
            cd: 1.45, stam: 1.1, dmg: [11, 15], acc: 96, crit: 18,
            onHit: { heat: 2, scaleHeat: 0.6 },
            synergyDesc: "★ 공격마다 열기 +2 · 내 열기 1당 추가 피해 +0.6!",
            desc: "[조합: 강철 영웅검 + 타오르는 석탄] 타오르는 열기만큼 검격이 거세지는 전설의 화염 마검.",
        },
        mana_blade: {
            id: "mana_blade", name: "별빛 마나검", tags: ["weapon", "magic"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[0,2]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "magic",
            cd: 1.4, stam: 0.8, dmg: [11, 15], acc: 98, crit: 22,
            onHit: { manaSpend: 2, manaBonusDmg: 9, luck: 1 },
            synergyDesc: "★ 스태미나 0.8 · 마나 2 소모 시 참격 피해 +9 및 행운 +1!",
            desc: "[조합: 강철 영웅검 + 푸른 마나구슬] 마나 도관과 결합하면 초고속 검기를 날리는 전설의 마검.",
        },
        archmage_staff: {
            id: "archmage_staff", name: "대현자의 화염장", tags: ["weapon", "fire", "magic"], rarity: "epic", cost: 11, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[0,2]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "magic",
            cd: 1.75, stam: 0.75, dmg: [8, 12], acc: 95, startMana: 2,
            onHit: { heat: 1, manaGain: 1, manaSpend: 2, manaBonusDmg: 6 },
            synergyDesc: "★ 공격 시 열기+1·마나+1 생성 후 마나 2가 모이면 폭발 피해 +6!",
            desc: "[조합: 불꽃 마법봉 + 푸른 마나구슬] 스스로 마나를 순환시켜 화염탄을 난사하는 지팡이입니다.",
        },
        emerald_bow: {
            id: "emerald_bow", name: "신록의 명궁", tags: ["weapon", "nature"], rarity: "epic", cost: 11, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[1,1]], stars: [[1,0],[2,1],[0,2]], starTag: "nature",
            cd: 1.58, stam: 1.05, dmg: [10, 15], acc: 95, crit: 25, startLuck: 2,
            onHit: { luck: 1, poison: 1 },
            synergyDesc: "★ 치명타율 25% · 적중 시 행운 +1 & 독 +1 동시 부여!",
            desc: "[조합: 사냥용 단궁 + 행운 도토리] 빗나가지 않는 독화살로 치명타를 꽂아 넣는 명궁.",
        },

        // ---------------- 2차 확장 신규 장비 & 조합 장비 ----------------
        warhammer: {
            id: "warhammer", name: "강철 전투망치", tags: ["weapon"], rarity: "common", cost: 4,
            cells: [[0,0],[1,0],[0,1]], stars: [[1,1],[0,2]], starTag: "armor",
            cd: 2.1, stam: 1.15, dmg: [8, 12], acc: 89, stripBlock: 4,
            onHit: { empowerChance: 35 },
            synergyDesc: "★ 방어 아이템당 피해 +2 · 적중 시 적 방어도 4 분쇄 및 35% 힘 +1",
            desc: "강철전사의 주력 둔기. 숫돌과 합쳐 분쇄의 거대망치로 진화합니다!",
        },
        vampire_fang: {
            id: "vampire_fang", name: "핏빛 송곳니", tags: ["alchemy", "nature"], rarity: "uncommon", cost: 5,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "weapon",
            cd: 2.6, dmg: [3, 5], stam: 0.0, acc: 96, heal: 3,
            synergyDesc: "★ 인접 무기가 적중할 때 체력 +2 흡혈 부여!",
            desc: "스태미나를 쓰지 않고 물어뜯으며 인접 무기에 흡혈 능력을 불어넣습니다. 채찍·단검과 조합 가능!",
        },
        frost_crystal: {
            id: "frost_crystal", name: "만년설 수정", tags: ["magic", "armor"], rarity: "uncommon", cost: 5,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "armor",
            startBlock: 7, cd: 2.9, block: 6, inflictChill: 1,
            synergyDesc: "★ 인접 방어구마다 시작 방어도 +4 · 발동마다 적 냉기(감속) +1",
            desc: "차디찬 한기로 적의 아이템 발동 속도를 늦추고 방어도를 쌓습니다. 사슬갑옷·장검과 조합 가능!",
        },
        horn_of_fury: {
            id: "horn_of_fury", name: "투사의 뿔피리", tags: ["armor", "nature"], rarity: "rare", cost: 6,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1],[0,1],[1,1]], starTag: "weapon",
            cd: 3.1, block: 8, stamGain: 0.7, empowerGain: 1,
            synergyDesc: "★ 인접 무기마다 시작 방어도 +3 · 매 발동 힘 +1 & 스태미나 +0.7",
            desc: "전투가 길어질수록 모든 무기의 공격력을 끌어올리는 전쟁 뿔피리입니다.",
        },
        titan_maul: {
            id: "titan_maul", name: "분쇄의 거대망치", tags: ["weapon"], rarity: "epic", cost: 11, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1],[0,2]], stars: [[1,1],[1,2]], starTag: "armor",
            cd: 1.95, stam: 1.45, dmg: [14, 19], acc: 92, crit: 15, stripBlock: 9, scaleEmpower: 2,
            onHit: { empowerChance: 55 },
            synergyDesc: "★ 힘 효과 2배 · 방어도 9 분쇄 · 적중 시 55% 확률로 힘 +1!",
            desc: "[조합: 강철 전투망치 + 장인의 숫돌] 어떤 중갑도 단숨에 부숴버리는 거대 전추.",
        },
        crimson_whip: {
            id: "crimson_whip", name: "선혈의 가시채찍", tags: ["weapon", "nature", "alchemy"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[1,1]], stars: [[0,1],[2,0],[2,1]], starTag: "nature",
            cd: 1.8, stam: 1.15, dmg: [10, 14], acc: 94, heal: 4,
            onHit: { thorns: 1, scaleThorns: 1.2, poison: 1 },
            synergyDesc: "★ 공격마다 체력 +4 흡혈, 가시 +1, 독 +1 및 내 가시×1.2 추가 피해!",
            desc: "[조합: 가시 덩굴채찍 + 핏빛 송곳니] 공격과 흡혈, 반사를 동시에 수행하는 전설의 채찍.",
        },
        glacier_armor: {
            id: "glacier_armor", name: "빙하의 성갑", tags: ["armor", "magic"], rarity: "legendary", cost: 13, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1],[1,1],[0,2],[1,2]], stars: [[-1,1],[2,1],[-1,0],[2,0]], starTag: "armor",
            cd: 2.5, block: 19, startBlock: 32, inflictChill: 2,
            synergyDesc: "★ 시작 방어 +32 · 발동마다 방어도 +19 및 적에게 냉기(감속) +2!",
            desc: "[조합: 사슬 갑옷 + 만년설 수정] 적의 공격 속도를 얼어붙게 만드는 난공불락의 성갑.",
        },
        frostfire_blade: {
            id: "frostfire_blade", name: "극광의 빙염검", tags: ["weapon", "fire", "magic"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[0,2]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "any",
            cd: 1.4, stam: 0.95, dmg: [11, 15], acc: 97, crit: 20,
            onHit: { heat: 1, chillEnemy: 1, scaleDualTemp: 0.65 },
            synergyDesc: "★ 적중 시 내 열기 +1 & 적 냉기 +1 · (내 열기 + 적 냉기)×0.65 추가 피해!",
            desc: "[조합: 강철 영웅검 + 만년설 수정] 냉기와 열기의 온도 차로 폭발적인 참격을 날립니다.",
        },

        // ---------------- 5라운드 전직 유물 8종 (클래스별 2종 택1, 무료 지급) ----------------
        relic_sniper: {
            id: "relic_sniper", name: "매눈의 조준경", tags: ["relic", "weapon", "nature"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "weapon",
            startLuck: 4, cd: 2.1, luckGain: 1, stamGain: 0.65, heal: 4, relicCritDmgBonus: 0.5,
            synergyDesc: "★ [숲지기 유물] 시작 행운+4 · 매 2.1초 행운+1·스태미나+0.65·회복+4 · 인접 무기 치명타 배율 +50% & 필중!",
            desc: "5라운드 전직 유물. 치명타 한 방의 파괴력과 지속력을 동시에 끌어올립니다.",
        },
        relic_bramble: {
            id: "relic_bramble", name: "세계수의 가시관", tags: ["relic", "nature", "armor"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0],[1,0]], stars: [[0,1],[1,1]], starTag: "nature",
            startThorns: 4, startRegen: 2, cd: 2.6, block: 7, thornsGain: 1,
            synergyDesc: "★ [숲지기 유물] 시작 가시 +4, 재생 +2 · 매 발동 방어도 +7 & 가시 +1",
            desc: "5라운드 전직 유물. 자연과 가시 반사 빌드의 영원한 수호관입니다.",
        },
        relic_plague: {
            id: "relic_plague", name: "역병의 향로", tags: ["relic", "alchemy"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "alchemy",
            cd: 2.4, inflictPoison: 3, heal: 3,
            synergyDesc: "★ [연금술사 유물] 매 2.4초 적 독 +3 & 회복 +3 · 인접 연금 속도 +15%",
            desc: "5라운드 전직 유물. 독 안개로 전장을 뒤덮어 적을 서서히 잠식합니다.",
        },
        relic_philosopher: {
            id: "relic_philosopher", name: "현자의 돌", tags: ["relic", "alchemy", "magic"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "any",
            startMana: 3, startRegen: 2, cd: 2.8, heal: 5, empowerGain: 1, cleanse: 1,
            synergyDesc: "★ [연금술사 유물] 시작 마나+3·재생+2 · 매 2.8초 회복+5, 힘+1, 정화 1",
            desc: "5라운드 전직 유물. 완전무결한 생명력과 마력을 순환시키는 연금술의 정점.",
        },
        relic_solaris: {
            id: "relic_solaris", name: "태양심장 노심", tags: ["relic", "fire"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "fire",
            startHeat: 3, cd: 2.5, heatGain: 1, burnEnemyByHeat: 0.45,
            synergyDesc: "★ [화염술사 유물] 시작 열기 +3 · 매 2.5초 열기 +1 및 내 열기의 45% 화염 직격!",
            desc: "5라운드 전직 유물. 쌓아 올린 열기를 적을 태우는 불길로 전환합니다.",
        },
        relic_astral: {
            id: "relic_astral", name: "별무리 마력진", tags: ["relic", "magic", "fire"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1],[0,1],[1,1]], starTag: "magic",
            startMana: 5, cd: 2.2, manaGain: 2, block: 6, manaBurstAt10: true,
            synergyDesc: "★ [화염술사 유물] 시작 마나 +5 · 매 2.2초 마나+2·방어+6 및 마나 10 과충전 폭발!",
            desc: "5라운드 전직 유물. 마나 소모 무기와 마도서를 무한 동력으로 가동합니다.",
        },
        relic_bloodrage: {
            id: "relic_bloodrage", name: "광전사의 투혼문장", tags: ["relic", "weapon"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "weapon",
            cd: 2.7, stamGain: 0.9, empowerGain: 1, heal: 3,
            synergyDesc: "★ [강철전사 유물] 매 2.7초 스태미나 +0.9, 힘 +1, 회복 +3 · 인접 무기 흡혈 +2",
            desc: "5라운드 전직 유물. 지치지 않는 스태미나와 폭발적인 힘으로 적을 몰아붙입니다.",
        },
        relic_bastion: {
            id: "relic_bastion", name: "강철성채의 방패인장", tags: ["relic", "armor"], rarity: "legendary", cost: 10, shopHidden: true, isRelic: true,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1],[0,1],[1,1]], starTag: "armor",
            startBlock: 18, startThorns: 3, cd: 2.5, block: 10, slamByBlockPct: 25,
            synergyDesc: "★ [강철전사 유물] 시작 방어+18·가시+3 · 매 2.5초 방어+10 후 현재 방어도의 25% 방패 강타!",
            desc: "5라운드 전직 유물. 방어도를 쌓을수록 그 무게로 적을 짓누르는 공방일체 유물.",
        },

        // ---------------- 3차 대규모 확장 가방 & 기본 장비 (12종) ----------------
        bag_frost: {
            id: "bag_frost", name: "빙결 주머니", isBag: true, tags: ["bag", "magic"], rarity: "uncommon", cost: 5,
            cells: [[0,0],[1,0],[0,1]], bagCol: "#264359", bagEdge: "#7be0ff",
            bagBonus: { startMana: 1, conduit: true },
            desc: "L자 3칸 빙결 가방. 전투 시작 시 마나 +1, 내부 아이템 속도 +12%.",
        },
        bag_gold: {
            id: "bag_gold", name: "황금 성물함", isBag: true, tags: ["bag", "relic"], rarity: "rare", cost: 7,
            cells: [[0,0],[1,0],[2,0],[1,1]], bagCol: "#4f3d1e", bagEdge: "#ffd66b",
            bagBonus: { maxStamina: 0.6, startMana: 2 },
            desc: "T자 4칸 황금 가방. 최대 스태미나 +0.6, 전투 시작 시 마나 +2.",
        },
        rusty_shield: {
            id: "rusty_shield", name: "무쇠 방패", tags: ["armor"], rarity: "common", cost: 3,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "armor",
            cd: 2.7, block: 6, startBlock: 7,
            synergyDesc: "★ 양옆 방어구마다 방어도 +2 · 숫돌과 조합해 강철 대방패 제작!",
            desc: "튼튼한 소형 방패입니다. 장인의 숫돌과 합쳐 강철 대방패가 됩니다.",
        },
        honey_jar: {
            id: "honey_jar", name: "황금 꿀단지", tags: ["nature", "alchemy"], rarity: "common", cost: 3,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "nature",
            cd: 3.1, heal: 5, stamGain: 0.55,
            synergyDesc: "★ 자연 아이템당 체력 회복 +1 · 푸른 약초단과 조합해 왕실 벌꿀 제작!",
            desc: "달콤한 꿀로 체력과 스태미나를 동시에 채워 줍니다.",
        },
        pepper_bomb: {
            id: "pepper_bomb", name: "불꽃 고추", tags: ["fire", "nature"], rarity: "common", cost: 3,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "fire",
            cd: 3.0, heatGain: 2, dmg: [3, 5], acc: 92,
            synergyDesc: "★ 화염 아이템당 피해 +1 · 타오르는 석탄과 조합해 지옥불 폭탄 제작!",
            desc: "매운 열기를 내뿜는 고추. 초반 화염 빌드에 제격입니다.",
        },
        iron_boots: {
            id: "iron_boots", name: "무쇠 장화", tags: ["armor"], rarity: "uncommon", cost: 4,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1]], starTag: "weapon",
            startBlock: 6, cd: 2.9, block: 5, stamGain: 0.6,
            synergyDesc: "★ 위쪽 무기마다 속도 +10% · 스태미나 +0.2 · 질풍 물약과 조합해 질풍 장화 제작!",
            desc: "무게 중심을 잡아 방어도와 스태미나를 보충합니다.",
        },
        crystal_vial: {
            id: "crystal_vial", name: "수정 약병", tags: ["alchemy", "magic"], rarity: "uncommon", cost: 4,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "magic",
            cd: 2.8, manaGain: 2, heal: 3,
            synergyDesc: "★ 마도 아이템당 회복 +1 · 푸른 마나구슬과 조합해 마나 영약 제작!",
            desc: "마나를 모으며 체력을 소폭 회복시키는 신비한 약병입니다.",
        },
        oak_staff: {
            id: "oak_staff", name: "참나무 지팡이", tags: ["weapon", "nature", "magic"], rarity: "common", cost: 4,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "nature",
            cd: 2.0, stam: 0.7, dmg: [4, 7], acc: 92, onHit: { manaGain: 1 },
            synergyDesc: "★ 자연 아이템당 발동마다 회복 +1 · 푸른 약초단과 조합해 드루이드 지팡이 제작!",
            desc: "자연의 기운을 머금은 지팡이. 적중 시 마나 +1.",
        },
        silver_ring: {
            id: "silver_ring", name: "은빛 반지", tags: ["magic", "nature"], rarity: "uncommon", cost: 4,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "any",
            startLuck: 1, cd: 3.0, luckGain: 1, block: 3,
            synergyDesc: "★ 1칸 다재다능 반지 · 행운 도토리와 조합해 행운의 인장 제작!",
            desc: "행운과 방어를 동시에 챙기는 작은 장신구입니다.",
        },
        bone_amulet: {
            id: "bone_amulet", name: "해골 부적", tags: ["magic", "alchemy"], rarity: "uncommon", cost: 5,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "weapon",
            cd: 3.0, inflictPoison: 1, empowerGain: 1,
            synergyDesc: "★ 적에게 독 +1 & 힘 +1 · 핏빛 송곳니와 조합해 흡혈 마검 재료!",
            desc: "어둠의 기운으로 힘과 독을 동시에 쌓아 줍니다.",
        },
        amber_gem: {
            id: "amber_gem", name: "호박 보석", tags: ["fire", "magic"], rarity: "uncommon", cost: 5,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "fire",
            startHeat: 2, cd: 2.8, heatGain: 1, block: 4,
            synergyDesc: "★ 화염 아이템당 방어 +2 · 강철 전투망치와 조합해 번개 전추 제작!",
            desc: "태양빛을 가둔 호박 보석. 열기와 방어도를 함께 공급합니다.",
        },
        steel_gloves: {
            id: "steel_gloves", name: "강철 건틀릿", tags: ["armor", "weapon"], rarity: "rare", cost: 6,
            cells: [[0,0],[1,0]], stars: [[0,1],[1,1]], starTag: "weapon",
            startBlock: 8, cd: 2.4, block: 6, empowerGain: 1,
            synergyDesc: "★ 무기 옆에서 힘 +1 & 방어도 +6 · 방패/망치와 최고의 궁합!",
            desc: "공격력과 방어력을 한꺼번에 끌어올리는 중갑 장갑입니다.",
        },

        // ---------------- 3차 대규모 확장 조합 전용 장비 (12종) ----------------
        steel_shield: {
            id: "steel_shield", name: "강철 대방패", tags: ["armor"], rarity: "uncommon", cost: 7, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0],[-1,1],[1,1]], starTag: "armor",
            cd: 2.3, block: 12, startBlock: 14,
            synergyDesc: "★ 2칸 고효율 방패! 발동마다 방어도 +12, 시작 방어도 +14",
            desc: "[조합: 무쇠 방패 + 장인의 숫돌] 좁은 공간에도 들어가기 좋은 단단한 강철 방패.",
        },
        royal_honey: {
            id: "royal_honey", name: "왕실 벌꿀", tags: ["nature", "alchemy"], rarity: "rare", cost: 8, shopHidden: true, crafted: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "nature",
            cd: 2.4, heal: 9, stamGain: 1.0, cleanse: 1,
            synergyDesc: "★ 매 2.4초 회복 +9, 스태미나 +1.0, 독/냉기 정화 1!",
            desc: "[조합: 황금 꿀단지 + 푸른 약초단] 황제의 건강을 지키던 1칸 최고급 영양식.",
        },
        inferno_bomb: {
            id: "inferno_bomb", name: "지옥불 폭탄", tags: ["fire", "alchemy"], rarity: "rare", cost: 8, shopHidden: true, crafted: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "fire",
            cd: 2.3, dmg: [8, 12], acc: 95, onHit: { heat: 2 },
            synergyDesc: "★ 매 2.3초 화염 피해 8~12 + 열기 +2 폭발!",
            desc: "[조합: 불꽃 고추 + 타오르는 석탄] 적에게 불벼락을 안기는 1칸 화염 폭탄.",
        },
        wind_boots: {
            id: "wind_boots", name: "질풍의 장화", tags: ["armor", "alchemy"], rarity: "rare", cost: 8, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0]], stars: [[0,-1],[1,-1]], starTag: "weapon",
            startBlock: 10, cd: 2.2, block: 8, stamGain: 1.2, luckGain: 1,
            synergyDesc: "★ 매 2.2초 방어도 +8, 스태미나 +1.2, 행운 +1!",
            desc: "[조합: 무쇠 장화 + 질풍 물약] 바람처럼 가볍고 단단한 전설급 전투화.",
        },
        mana_elixir: {
            id: "mana_elixir", name: "마나의 영약", tags: ["alchemy", "magic"], rarity: "rare", cost: 8, shopHidden: true, crafted: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "magic",
            startMana: 4, cd: 2.2, manaGain: 3, heal: 7,
            synergyDesc: "★ 시작 마나 +4 · 매 2.2초 마나 +3 & 회복 +7!",
            desc: "[조합: 수정 약병 + 푸른 마나구슬] 마법사의 마나가 마르지 않게 해 주는 영약.",
        },
        druid_staff: {
            id: "druid_staff", name: "드루이드 지팡이", tags: ["weapon", "nature", "magic"], rarity: "rare", cost: 9, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "nature",
            cd: 1.75, stam: 0.65, dmg: [8, 12], acc: 95, heal: 5, onHit: { manaGain: 1, poison: 1 },
            synergyDesc: "★ 공격·회복(+5)·마나(+1)·독(+1)을 동시에 수행하는 만능 지팡이!",
            desc: "[조합: 참나무 지팡이 + 푸른 약초단] 숲의 생명력을 응축한 고대 지팡이.",
        },
        lucky_ring: {
            id: "lucky_ring", name: "행운의 인장", tags: ["magic", "nature"], rarity: "epic", cost: 10, shopHidden: true, crafted: true,
            cells: [[0,0]], stars: [[-1,0],[1,0],[0,-1],[0,1]], starTag: "any",
            startLuck: 4, cd: 2.3, luckGain: 2, empowerIfLuck5: 1,
            synergyDesc: "★ 시작 행운 +4 · 매 2.3초 행운 +2 (행운 5↑ 시 힘 +1)!",
            desc: "[조합: 은빛 반지 + 행운 도토리] 치명타 빌드의 꿈을 이뤄 주는 1칸 황금 인장.",
        },
        vampire_blade: {
            id: "vampire_blade", name: "흡혈의 마검", tags: ["weapon", "alchemy"], rarity: "epic", cost: 11, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1]], stars: [[-1,0],[1,0]], starTag: "weapon",
            cd: 1.65, stam: 0.75, dmg: [9, 13], acc: 95, crit: 15, heal: 6,
            onHit: { poison: 1 },
            synergyDesc: "★ 적중마다 독 +1 & 체력 +6 흡혈!",
            desc: "[조합: 해골 부적 + 핏빛 송곳니] 싸울수록 체력이 차오르는 저주받은 명검.",
        },
        frost_bow: {
            id: "frost_bow", name: "서리바람 명궁", tags: ["weapon", "magic", "nature"], rarity: "epic", cost: 11, shopHidden: true, crafted: true,
            cells: [[0,0],[0,1],[1,1]], stars: [[1,0],[2,1]], starTag: "magic",
            cd: 1.6, stam: 0.95, dmg: [10, 14], acc: 96, crit: 22,
            onHit: { chillEnemy: 2, luck: 1 },
            synergyDesc: "★ 적중 시 적 냉기(감속) +2 & 내 행운 +1!",
            desc: "[조합: 사냥용 단궁 + 만년설 수정] 적을 얼어붙게 만드는 아름다운 수정 활.",
        },
        plague_cauldron: {
            id: "plague_cauldron", name: "역병의 대가마", tags: ["alchemy", "magic"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[0,-1],[1,-1],[-1,0],[2,0],[0,2],[1,2]], starTag: "alchemy",
            cd: 2.3, heal: 8, inflictPoison: 4, manaGain: 2,
            synergyDesc: "★ 매 2.3초 회복 +8, 적 독 +4, 마나 +2!",
            desc: "[조합: 마녀의 가마솥 + 맹독 플라스크] 전장을 초록 안개로 채우는 궁극의 가마솥.",
        },
        thunder_maul: {
            id: "thunder_maul", name: "뇌신의 거대망치", tags: ["weapon", "fire"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1]], stars: [[1,1],[0,2]], starTag: "fire",
            cd: 1.8, stam: 1.2, dmg: [14, 20], acc: 95, crit: 22, stripBlock: 10,
            onHit: { heat: 2, empowerChance: 50 },
            synergyDesc: "★ 방어도 10 분쇄 · 열기 +2 · 50% 힘 +1 폭주!",
            desc: "[조합: 강철 전투망치 + 호박 보석] 내리칠 때마다 번개와 불꽃이 튀는 신화급 둔기.",
        },
        solar_armor: {
            id: "solar_armor", name: "태양신의 성갑", tags: ["armor", "fire"], rarity: "legendary", cost: 14, shopHidden: true, crafted: true,
            cells: [[0,0],[1,0],[0,1],[1,1]], stars: [[-1,0],[2,0],[-1,1],[2,1]], starTag: "fire",
            cd: 2.2, block: 16, startBlock: 22, startHeat: 3, heatGain: 2, reflectFire: 4,
            synergyDesc: "★ 시작 방어 +22 · 열기 +3 · 피격 화염 반사 4!",
            desc: "[조합: 태양열 방패 + 호박 보석] 태양의 불꽃으로 적을 태워 버리는 황금 갑옷.",
        },
    };

    // 인접 조합식 24종 (두 아이템이 가방 안에서 상하좌우 1칸 이상 맞닿으면 황금 실선 표시 → 다음 라운드 합체)
    const RECIPES = [
        { a: "wooden_sword",  b: "whetstone",     out: "hero_sword" },
        { a: "dagger",        b: "poison_flask",  out: "poison_dagger" },
        { a: "buckler",       b: "coal",          out: "sun_shield" },
        { a: "health_potion", b: "herb_pouch",    out: "greater_elixir" },
        { a: "hero_sword",    b: "coal",          out: "inferno_blade" },
        { a: "hero_sword",    b: "mana_orb",      out: "mana_blade" },
        { a: "fire_wand",     b: "mana_orb",      out: "archmage_staff" },
        { a: "shortbow",      b: "acorn_collar",  out: "emerald_bow" },
        { a: "warhammer",     b: "whetstone",     out: "titan_maul" },
        { a: "thorn_whip",    b: "vampire_fang",  out: "crimson_whip" },
        { a: "chainmail",     b: "frost_crystal", out: "glacier_armor" },
        { a: "hero_sword",    b: "frost_crystal", out: "frostfire_blade" },
        { a: "rusty_shield",  b: "whetstone",     out: "steel_shield" },
        { a: "honey_jar",     b: "herb_pouch",    out: "royal_honey" },
        { a: "pepper_bomb",   b: "coal",          out: "inferno_bomb" },
        { a: "iron_boots",    b: "stamina_potion",out: "wind_boots" },
        { a: "crystal_vial",  b: "mana_orb",      out: "mana_elixir" },
        { a: "oak_staff",     b: "herb_pouch",    out: "druid_staff" },
        { a: "silver_ring",   b: "acorn_collar",  out: "lucky_ring" },
        { a: "bone_amulet",   b: "vampire_fang",  out: "vampire_blade" },
        { a: "shortbow",      b: "frost_crystal", out: "frost_bow" },
        { a: "cauldron",      b: "poison_flask",  out: "plague_cauldron" },
        { a: "warhammer",     b: "amber_gem",     out: "thunder_maul" },
        { a: "sun_shield",    b: "amber_gem",     out: "solar_armor" },
    ];

    // ----------------------------------------------------------------
    // 1. 기하학 & 회전 유틸리티 (0, 1, 2, 3 = 0°, 90°, 180°, 270° 시계방향)
    // ----------------------------------------------------------------
    const ROT_CACHE = {};
    function getRotShape(itemId, rot) {
        const r = ((rot | 0) % 4 + 4) % 4;
        const key = itemId + ":" + r;
        if (ROT_CACHE[key]) return ROT_CACHE[key];
        const def = ITEMS[itemId];
        if (!def) return { cells: [[0,0]], stars: [], w: 1, h: 1 };
        const rotPt = ([x, y]) => {
            if (r === 0) return [x, y];
            if (r === 1) return [-y, x];
            if (r === 2) return [-x, -y];
            return [y, -x];
        };
        const rawC = def.cells.map(rotPt);
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const [x, y] of rawC) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
        }
        const cells = rawC.map(([x, y]) => {
            const nx = x - minX, ny = y - minY;
            if (nx > maxX) maxX = nx;
            if (ny > maxY) maxY = ny;
            return [nx, ny];
        });
        const stars = (def.stars || []).map((pt) => {
            const [rx, ry] = rotPt(pt);
            return [rx - minX, ry - minY];
        });
        return (ROT_CACHE[key] = { cells, stars, w: maxX + 1, h: maxY + 1 });
    }

    // ----------------------------------------------------------------
    // 2. 사운드 & 배경음 합성 엔진 (BpAudio — Web Audio 프로시저럴 + 스로틀링)
    // ----------------------------------------------------------------
    const BpAudio = (function () {
        let ac = null, master = null, bgmGain = null, sfxGain = null;
        let noiseBuf = null, bgmTimer = 0, curSongId = "", playing = null;
        let opts = { bgmVol: 0.4, sfxVol: 0.8 };
        try {
            const saved = JSON.parse(localStorage.getItem(OPT_KEY) || "null");
            if (saved && typeof saved.bgmVol === "number") opts = { ...opts, ...saved };
        } catch { /* 무시 */ }
        const lastAt = {};

        function saveOpts() {
            try { localStorage.setItem(OPT_KEY, JSON.stringify(opts)); } catch { /* 무시 */ }
        }
        function isMuted() {
            return !!(window.Chip && Chip.isMuted && Chip.isMuted());
        }
        function ensure() {
            if (typeof window === "undefined") return null;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            if (!ac) {
                ac = new AC();
                master = ac.createGain();
                // 고음질 마스터링 체인: 소프트 컴프레서 + 따뜻한 하이쉘프 롤오프 + 공간감 에코 버스
                const comp = ac.createDynamicsCompressor();
                comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4;
                comp.attack.value = 0.006; comp.release.value = 0.16;
                const delay = ac.createDelay(0.5);
                delay.delayTime.value = 0.19;
                const fb = ac.createGain(); fb.gain.value = 0.24;
                const revWet = ac.createGain(); revWet.gain.value = 0.16;
                const revLP = ac.createBiquadFilter(); revLP.type = "lowpass"; revLP.frequency.value = 2600;
                delay.connect(revLP); revLP.connect(fb); fb.connect(delay); revLP.connect(revWet); revWet.connect(comp);

                bgmGain = ac.createGain();
                sfxGain = ac.createGain();
                bgmGain.connect(comp); bgmGain.connect(delay);
                sfxGain.connect(comp);
                comp.connect(master);
                master.connect(ac.destination);
            }
            if (ac.state !== "running" && ac.state !== "closed") ac.resume().catch(() => {}); // 아이폰의 interrupted 상태 포함
            master.gain.value = isMuted() ? 0 : 1;
            bgmGain.gain.value = opts.bgmVol;
            sfxGain.gain.value = opts.sfxVol;
            decodeSamples();
            if (bgmBlocked) { const id = bgmBlocked; bgmBlocked = ""; curSongId = ""; playBgm(id); } // 첫 클릭 뒤 자동 재생 허용
            return ac;
        }
        // 녹음된 효과음(assets.js) — 있으면 이것을, 없으면 아래 합성음을 씀
        let samples = null, decoded = false, bgmBlocked = "";
        const bufs = {};
        function setSamples(o) { samples = o; decoded = false; if (ac) decodeSamples(); }
        function decodeSamples() {
            if (decoded || !samples || !ac) return;
            decoded = true;
            for (const k in samples) {
                const bin = atob(samples[k]), u8 = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
                ac.decodeAudioData(u8.buffer).then((b) => { bufs[k] = b; }).catch(() => {});
            }
        }
        function getNoise(c) {
            if (!noiseBuf) {
                noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
                const d = noiseBuf.getChannelData(0);
                for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
            }
            return noiseBuf;
        }
        function osc(type, f0, f1, t0, dur, vol, out) {
            const c = ensure(); if (!c) return;
            const o = c.createOscillator(), g = c.createGain();
            o.type = type;
            o.frequency.setValueAtTime(Math.max(24, f0), t0);
            if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(24, f1), t0 + dur);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.008, dur * 0.25));
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            o.connect(g); g.connect(out || sfxGain);
            o.start(t0); o.stop(t0 + dur + 0.02);
        }
        function hiss(ftype, f0, f1, t0, dur, vol, q = 1.2, out) {
            const c = ensure(); if (!c) return;
            const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
            s.buffer = getNoise(c); s.loop = true;
            f.type = ftype; f.Q.value = q;
            f.frequency.setValueAtTime(Math.max(40, f0), t0);
            if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.01, dur * 0.3));
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            s.connect(f); f.connect(g); g.connect(out || sfxGain);
            s.start(t0); s.stop(t0 + dur + 0.02);
        }

        const DEFS = {
            pickup:     (t, p) => { hiss("bandpass", 900, 1800, t, 0.05, 0.22); osc("triangle", 380 * p, 560 * p, t, 0.06, 0.28); },
            place:      (t, p) => { hiss("lowpass", 700, 300, t, 0.06, 0.28); osc("triangle", 310 * p, 165 * p, t, 0.08, 0.36); },
            rotate:     (t, p) => { hiss("highpass", 1800, 4800, t, 0.045, 0.18); osc("sine", 540 * p, 720 * p, t, 0.05, 0.22); },
            undo:       (t) => { osc("triangle", 520, 340, t, 0.07, 0.26); osc("triangle", 340, 240, t + 0.05, 0.08, 0.24); },
            error:      (t) => { osc("sawtooth", 185, 140, t, 0.09, 0.25); osc("sawtooth", 145, 115, t + 0.08, 0.11, 0.25); },
            star_on:    (t, p) => { osc("sine", 1046 * p, 1046 * p, t, 0.14, 0.24); osc("sine", 1568 * p, 1568 * p, t + 0.03, 0.18, 0.2); },
            craft_link: (t) => { [659, 880, 1175].forEach((f, i) => osc("sine", f, f, t + i * 0.045, 0.16, 0.22)); },
            craft_done: (t) => {
                hiss("bandpass", 2200, 900, t, 0.12, 0.35, 2.5);
                osc("triangle", 280, 120, t, 0.11, 0.4);
                [523, 659, 784, 1047].forEach((f, i) => osc("triangle", f, f, t + 0.09 + i * 0.055, 0.22, 0.3));
            },
            buy:        (t) => { osc("square", 988, 988, t, 0.055, 0.2); osc("sine", 1319, 1319, t + 0.05, 0.16, 0.28); },
            sell:       (t) => { osc("sine", 1175, 1175, t, 0.05, 0.22); osc("triangle", 880, 880, t + 0.05, 0.13, 0.25); },
            reroll:     (t) => { [0, 0.045, 0.09].forEach((d, i) => { hiss("bandpass", 1400 + i * 400, 1000, t + d, 0.035, 0.26, 2); osc("triangle", 420 + i * 90, 300, t + d, 0.035, 0.18); }); },
            lock:       (t) => { osc("square", 720, 520, t, 0.04, 0.2); osc("sine", 960, 960, t + 0.035, 0.05, 0.18); },
            anvil:      (t) => { osc("square", 1480, 720, t, 0.08, 0.28); osc("sine", 2220, 1980, t, 0.22, 0.22); hiss("highpass", 2500, 900, t, 0.12, 0.3); },
            slash:      (t, p) => { hiss("bandpass", 2800 * p, 650, t, 0.08, 0.32, 1.1); osc("sawtooth", 320 * p, 120, t, 0.07, 0.22); },
            crit:       (t, p) => { hiss("lowpass", 1400, 180, t, 0.15, 0.45); osc("sawtooth", 520 * p, 110, t, 0.14, 0.34); osc("sine", 1568, 2093, t + 0.02, 0.14, 0.25); },
            block:      (t, p) => { osc("triangle", 620 * p, 360, t, 0.08, 0.28); hiss("bandpass", 2000, 1200, t, 0.06, 0.22, 2.2); },
            poison:     (t, p) => { osc("sine", 280 * p, 430 * p, t, 0.07, 0.2); osc("sine", 350 * p, 520 * p, t + 0.05, 0.07, 0.18); },
            fire:       (t) => { hiss("lowpass", 1200, 320, t, 0.14, 0.34, 0.9); osc("sawtooth", 220, 130, t, 0.1, 0.18); },
            heal:       (t, p) => { osc("sine", 659 * p, 880 * p, t, 0.11, 0.22); osc("sine", 988 * p, 1319 * p, t + 0.05, 0.13, 0.2); },
            chill:      (t, p) => { hiss("highpass", 3600, 7200, t, 0.08, 0.18, 2.5); osc("sine", 1480 * p, 1120 * p, t, 0.11, 0.2); },
            relic:      (t) => { [523, 659, 784, 1047, 1319].forEach((f, i) => osc("sine", f, f, t + i * 0.055, 0.28, 0.26)); },
            combo:      (t, p) => { [587, 740, 880, 1175].forEach((f, i) => osc("triangle", f * p, f * p, t + i * 0.04, 0.18, 0.24)); },
            thunder:    (t) => { hiss("lowpass", 1800, 140, t, 0.32, 0.48, 0.9); osc("sawtooth", 140, 48, t, 0.28, 0.32); },
            sparkle:    (t, p) => { [1319, 1760, 2093].forEach((f, i) => osc("sine", f * p, f * p, t + i * 0.035, 0.16, 0.18)); },
            tactic:     (t) => { [440, 554, 659, 880].forEach((f, i) => osc("sawtooth", f, f * 1.01, t + i * 0.045, 0.2, 0.22)); },
            round_win:  (t) => { [523, 659, 784, 1047].forEach((f, i) => osc("triangle", f, f, t + i * 0.085, 0.24, 0.32)); },
            round_lose: (t) => { [392, 349, 311, 262].forEach((f, i) => osc("triangle", f, f * 0.98, t + i * 0.12, 0.24, 0.32)); },
            run_victory:(t) => { [523, 659, 784, 1047, 988, 1047, 1319].forEach((f, i) => osc("triangle", f, f, t + i * 0.095, 0.28, 0.34)); },
        };

        const TUNED = new Set(["star_on", "craft_link", "craft_done", "heal", "relic", "combo", "tactic", "round_win", "round_lose", "run_victory", "sparkle"]); // 음정이 있는 소리
        function sfx(name) {
            if (isMuted() || opts.sfxVol <= 0.01) return;
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            const minGap = (name === "slash" || name === "block" || name === "poison" || name === "heal" || name === "fire") ? 72 : 35;
            if (lastAt[name] && now - lastAt[name] < minGap) return;
            lastAt[name] = now;
            const c = ensure(); if (!c) return;
            const pitch = 0.97 + Math.random() * 0.06;
            if (bufs[name]) {
                const src = c.createBufferSource();
                src.buffer = bufs[name];
                src.playbackRate.value = TUNED.has(name) ? 1 : pitch;
                src.connect(sfxGain);
                src.start();
            } else if (DEFS[name]) DEFS[name](c.currentTime + 0.008, pitch);
        }

        // 배경음 3곡 (shop_bgm: 따뜻한 선술집 96BPM, battle_bgm: 결투 136BPM, boss_bgm: 매치포인트/위기 152BPM)
        const NOTE = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
        function nFreq(n) {
            const m = /^([A-G])(#|b)?(\d)$/.exec(n);
            if (!m) return 0;
            const s = NOTE[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12;
            return 440 * Math.pow(2, s / 12);
        }
        function parseSeq(str) {
            return str.trim().split(/\s+/).map((tok) => {
                const [n, b] = tok.split(":");
                return { n, b: Number(b || 1) };
            });
        }
        const SONGS = {
            shop_bgm: {
                bpm: 94,
                tracks: [
                    { wave: "triangle", vol: 0.28, gate: 0.85, notes: "C4:1 E4:.5 G4:.5 A4:1 G4:1 F4:1 E4:.5 C4:.5 D4:1.5 -:0.5 C4:1 E4:.5 G4:.5 A4:1 C5:1 B4:.5 G4:.5 A4:.5 B4:.5 C5:1.5 -:0.5" },
                    { wave: "sine",     vol: 0.24, gate: 0.9,  notes: "C3:2 F3:2 G3:2 C3:2 A2:2 F3:2 G3:2 C3:2" },
                    { wave: "triangle", vol: 0.12, gate: 0.5,  notes: "G4:.5 E4:.5 C4:.5 E4:.5 A4:.5 F4:.5 C4:.5 F4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 E4:.5 C4:.5 E4:.5 E4:.5 C4:.5 A3:.5 C4:.5 A4:.5 F4:.5 C4:.5 F4:.5 G4:.5 D4:.5 B3:.5 D4:.5 G4:.5 E4:.5 C4:1" },
                ],
            },
            battle_bgm: {
                bpm: 136,
                tracks: [
                    { wave: "square",   vol: 0.15, gate: 0.72, notes: "A4:.5 A4:.5 C5:.5 D5:.5 E5:1 E5:.5 D5:.5 C5:.5 D5:.5 C5:.5 A4:.5 G4:1 E4:1 A4:.5 A4:.5 C5:.5 D5:.5 E5:1 G5:.5 E5:.5 D5:.5 C5:.5 B4:.5 G4:.5 A4:1.5 -:.5" },
                    { wave: "triangle", vol: 0.28, gate: 0.85, notes: "A2:.5 A2:.5 E3:.5 A2:.5 C3:.5 C3:.5 G3:.5 C3:.5 G2:.5 G2:.5 D3:.5 G2:.5 E2:.5 E2:.5 B2:.5 E2:.5 A2:.5 A2:.5 E3:.5 A2:.5 F2:.5 F2:.5 C3:.5 F2:.5 G2:.5 G2:.5 E2:.5 G2:.5 A2:1 A2:1" },
                    { wave: "noise",    vol: 0.1,  gate: 0.25, notes: "1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 5200:.5 2400:.5 5200:.5 1800:.5 2400:.5 1800:1" },
                ],
            },
            boss_bgm: {
                bpm: 154,
                tracks: [
                    { wave: "sawtooth", vol: 0.14, gate: 0.7,  notes: "D5:.5 D5:.5 F5:.5 G5:.5 A5:1 Bb5:.5 A5:.5 G5:.5 F5:.5 E5:.5 F5:.5 D5:1 A4:1 D5:.5 F5:.5 A5:.5 G5:.5 F5:.5 E5:.5 D5:.5 C#5:.5 D5:1.5 -:.5" },
                    { wave: "triangle", vol: 0.3,  gate: 0.85, notes: "D2:.5 D3:.5 D2:.5 D3:.5 Bb1:.5 Bb2:.5 Bb1:.5 Bb2:.5 G2:.5 G3:.5 A2:.5 A3:.5 D2:.5 D3:.5 A2:.5 A1:.5 D2:.5 D3:.5 F2:.5 F3:.5 G2:.5 G3:.5 A2:.5 C#3:.5 D3:1 D2:1" },
                    { wave: "noise",    vol: 0.12, gate: 0.28, notes: "1500:.5 4800:.5 2200:.5 4800:.5 1500:.5 4800:.5 2200:.5 4800:.5 1500:.5 4800:.5 2200:.5 4800:.5 1500:.5 2200:.5 1500:.5 4800:.5 1500:.5 4800:.5 2200:.5 4800:.5 1500:.5 4800:.5 2200:.5 4800:.5 1500:.5 2200:.5 1500:1" },
                ],
            },
        };

        // 배경음악: games/backpack/bgm-<id>.ogg 를 반복 재생하고, 곡이 바뀔 때 서서히 넘김
        let el = null, elVol = 0, fades = [], volTimer = 0;
        const fileMissing = {};
        const goal = () => (isMuted() ? 0 : opts.bgmVol);
        function volTick() {
            elVol += (goal() - elVol) * 0.25;
            if (el) el.volume = Math.max(0, Math.min(1, elVol));
            fades = fades.filter((f) => { f.v *= 0.72; if (f.v < 0.01) { f.a.pause(); return false; } f.a.volume = f.v; return true; });
            if (!el && !fades.length) { clearInterval(volTimer); volTimer = 0; }
        }
        function dropEl() { if (el) { fades.push({ a: el, v: el.volume }); el = null; } }
        function stopSynth() { clearInterval(bgmTimer); bgmTimer = 0; playing = null; }
        function stopBgm() { stopSynth(); dropEl(); curSongId = ""; bgmBlocked = ""; }
        function playBgm(id) {
            if (curSongId === id && (playing || el)) return;
            stopBgm();
            curSongId = id;
            if (typeof Audio === "undefined" || fileMissing[id]) { playSynthBgm(id); return; }
            const a = new Audio(`${BASE}backpack/bgm-${id}.ogg`);
            a.loop = true; a.volume = 0;
            a.onerror = () => { fileMissing[id] = true; if (el === a) { el = null; playSynthBgm(id); } };
            el = a; elVol = 0;
            if (!volTimer) volTimer = setInterval(volTick, 60);
            const pr = a.play();
            if (pr && pr.catch) pr.catch((e) => { if (e && e.name === "NotAllowedError" && el === a) { el = null; bgmBlocked = id; } });
        }
        function playSynthBgm(id) {
            stopSynth();
            curSongId = id;
            const song = SONGS[id];
            if (!song) return;
            const c = ensure(); if (!c) return;
            const spb = 60 / song.bpm;
            const tracks = song.tracks.map((tr) => ({ ...tr, seq: parseSeq(tr.notes), i: 0, at: 0, loopN: 0 }));
            const len = Math.max(...tracks.map((tr) => tr.seq.reduce((s, x) => s + x.b, 0)));
            playing = { start: c.currentTime + 0.08, spb, tracks, len };
            const sched = () => {
                if (!playing || !ac) return;
                master.gain.value = isMuted() ? 0 : 1;
                bgmGain.gain.value = opts.bgmVol;
                const horizon = ac.currentTime + 0.32;
                for (const tr of playing.tracks) {
                    while (true) {
                        if (tr.i >= tr.seq.length) { tr.i = 0; tr.at = 0; tr.loopN++; }
                        const at = playing.start + (tr.at + tr.loopN * playing.len) * playing.spb;
                        if (at > horizon) break;
                        const nt = tr.seq[tr.i];
                        if (nt.n !== "-") {
                            const dur = Math.max(0.03, nt.b * playing.spb * (tr.gate || 0.8));
                            if (tr.wave === "noise") hiss("bandpass", Number(nt.n) || 3000, Number(nt.n) || 3000, at, dur, tr.vol, 2.0, bgmGain);
                            else osc(tr.wave, nFreq(nt.n), nFreq(nt.n), at, dur, tr.vol, bgmGain);
                        }
                        tr.at += nt.b; tr.i++;
                    }
                }
            };
            sched();
            bgmTimer = setInterval(sched, 110);
        }
        function setVol(kind, v) {
            opts[kind] = Math.max(0, Math.min(1, v));
            saveOpts(); ensure();
        }
        return { setSamples, sfx, playBgm, stopBgm, setVol, getOpts: () => opts, sync: ensure };
    })();

    // ----------------------------------------------------------------
    // 3. 프로시저럴 픽셀/벡터 아이콘 렌더러 (오프스크린 캐싱)
    // ----------------------------------------------------------------
    // ---------------- 블렌더(Blender)로 렌더링한 그림 (data URI 내장 · 오프라인) ----------------
    // 그림·효과음·글꼴은 games/backpack/assets.js 에 있음 (게임을 열 때 한 번만 읽음)
    const IMG = {};
    let assetsAsked = false;
    function loadArt() {
        if (assetsAsked || typeof document === "undefined") return;
        assetsAsked = true;
        const use = () => {
            const A = window.BACKPACK_ASSETS;
            if (!A) return;
            for (const k in A.art) {
                const im = new Image();
                im.onload = () => { delete TRIM_CACHE[k]; for (let r = 0; r < 4; r++) delete ICON_CACHE[k + ":" + r]; };
                im.src = A.art[k];
                IMG[k] = im;
            }
            if (typeof FontFace !== "undefined") {
                for (const [k, w] of [["r", "400"], ["b", "700"]]) {
                    new FontFace("BpBatang", `url(data:font/woff2;base64,${A.font[k]})`, { weight: w }).load().then((f) => document.fonts.add(f)).catch(() => {});
                }
            }
            BpAudio.setSamples(A.sfx);
        };
        if (window.BACKPACK_ASSETS) { use(); return; }
        const el = document.createElement("script");
        el.src = BASE + "backpack/assets.js";
        el.onload = use;
        el.onerror = () => { assetsAsked = false; }; // 파일이 없으면 예전 그림·합성음으로 동작
        document.head.appendChild(el);
    }
    const ready = (k) => IMG[k] && IMG[k].complete && IMG[k].naturalWidth > 0;

    const ICON_CACHE = {};
    function drawItemArt(ctx, id, w, h) {
        ctx.save();
        const cx = w / 2, cy = h / 2, m = Math.min(w, h);
        const px = (x, y, pw, ph, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(pw)), Math.max(1, Math.round(ph))); };
        const circ = (x, y, r, col, edge) => {
            if (edge) { ctx.fillStyle = edge; ctx.beginPath(); ctx.arc(x, y, r + 1.5, 0, Math.PI * 2); ctx.fill(); }
            ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        };
        const line = (x1, y1, x2, y2, lw, col) => {
            ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round";
            ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        };

        if (ITEMS[id] && ITEMS[id].isBag) {
            const d = ITEMS[id];
            px(cx - m * 0.34, cy - m * 0.28, m * 0.68, m * 0.58, d.bagEdge);
            px(cx - m * 0.3, cy - m * 0.24, m * 0.6, m * 0.5, d.bagCol);
            px(cx - m * 0.14, cy - m * 0.36, m * 0.28, m * 0.1, d.bagEdge);
            px(cx - m * 0.08, cy - m * 0.04, m * 0.16, m * 0.14, "#ffd66b");
            ctx.restore(); return;
        }

        switch (id) {
            case "wooden_sword":
                line(cx, h - 10, cx, 10, 6, "#5a3a22");
                line(cx, h - 18, cx, 11, 4, "#b88454");
                line(cx - 10, h - 20, cx + 10, h - 20, 4, "#7a5230");
                px(cx - 2, 12, 2, h - 34, "#e3b888");
                break;
            case "hero_sword":
            case "inferno_blade":
            case "mana_blade":
            case "frostfire_blade": {
                const bladeC = id === "inferno_blade" ? "#ff7847" : id === "mana_blade" ? "#6ec6ff" : id === "frostfire_blade" ? "#9cf5ff" : "#cfd8e8";
                const hiC = id === "inferno_blade" ? "#ffe37e" : id === "frostfire_blade" ? "#ff8e5e" : id === "mana_blade" ? "#e3f8ff" : "#ffffff";
                const guardC = id === "mana_blade" ? "#b88cff" : id === "frostfire_blade" ? "#7ce8ff" : "#ffd46b";
                if (id !== "hero_sword") circ(cx, cy - 6, m * 0.36, id === "inferno_blade" ? "#ff552233" : id === "frostfire_blade" ? "#ff774433" : "#55bbff33");
                line(cx, h - 8, cx, h - 24, 5, "#6b3e26");
                line(cx, h - 24, cx, 9, 7, "#282436");
                line(cx, h - 24, cx, 10, 5, bladeC);
                line(cx - 1, h - 26, cx - 1, 13, 2, hiC);
                line(cx - 12, h - 23, cx + 12, h - 23, 5, guardC);
                circ(cx, h - 7, 3.5, guardC);
                break;
            }
            case "dagger":
            case "poison_dagger": {
                const p = id === "poison_dagger";
                line(cx - 5, cy + 8, cx + 6, cy - 9, 5, p ? "#39b856" : "#b8c4d8");
                line(cx - 5, cy + 8, cx + 5, cy - 8, 2, p ? "#b8ff8a" : "#ffffff");
                line(cx - 9, cy + 4, cx - 1, cy + 11, 4, "#ffd46b");
                line(cx - 10, cy + 13, cx - 5, cy + 8, 4, "#6e4228");
                if (p) { circ(cx + 7, cy - 3, 2.8, "#7dff6b"); circ(cx + 4, cy + 5, 2.2, "#52d44a"); }
                break;
            }
            case "shortbow":
            case "emerald_bow": {
                const em = id === "emerald_bow";
                ctx.strokeStyle = em ? "#45c97a" : "#a87042";
                ctx.lineWidth = 5;
                ctx.beginPath(); ctx.arc(cx - 6, cy, m * 0.36, -1.1, 1.1); ctx.stroke();
                line(cx - 2, cy - m * 0.32, cx - 2, cy + m * 0.32, 1.8, "#e6e1f0");
                line(cx - 8, cy, cx + 14, cy, 2.6, em ? "#8effb2" : "#d9b482");
                px(cx + 11, cy - 3, 6, 6, em ? "#ffd66b" : "#cbd5e8");
                break;
            }
            case "battle_axe":
                line(cx - 10, h - 12, cx + 10, 12, 5, "#7d4e2d");
                ctx.fillStyle = "#b8c4d8";
                ctx.beginPath(); ctx.arc(cx + 6, 22, 16, -0.6, 1.8); ctx.lineTo(cx + 3, 22); ctx.fill();
                ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(cx + 6, 22, 15, -0.4, 1.5); ctx.stroke();
                break;
            case "pestle":
                line(cx - 3, 12, cx + 3, h - 14, 7, "#9c8f84");
                circ(cx + 3, h - 14, 7, "#cfc5bc", "#5e5652");
                circ(cx - 4, h - 10, 4, "#68d888");
                break;
            case "fire_wand":
            case "archmage_staff": {
                const big = id === "archmage_staff";
                line(cx, h - 9, cx, 18, big ? 5.5 : 4.5, "#6e422a");
                circ(cx, 16, big ? 9 : 7, "#ff6b3d", "#ffd46b");
                circ(cx, 14, big ? 5 : 3.5, "#fff2a6");
                if (big) circ(cx, 32, 4, "#6ec6ff");
                break;
            }
            case "spear":
                line(cx, h - 8, cx, 20, 4.5, "#875736");
                ctx.fillStyle = "#dce6f7";
                ctx.beginPath(); ctx.moveTo(cx, 6); ctx.lineTo(cx - 7, 24); ctx.lineTo(cx + 7, 24); ctx.closePath(); ctx.fill();
                px(cx - 7, 24, 14, 3, "#ffd46b");
                break;
            case "thorn_whip":
            case "crimson_whip": {
                const cr = id === "crimson_whip";
                ctx.strokeStyle = cr ? "#e03a58" : "#3ba65c"; ctx.lineWidth = 5;
                ctx.beginPath(); ctx.arc(cx, cy, m * 0.28, 0.3, 4.5); ctx.stroke();
                [[cx - 10, cy - 8], [cx + 8, cy - 12], [cx + 12, cy + 6], [cx - 4, cy + 12]].forEach(([x, y]) => px(x - 2, y - 2, 5, 5, cr ? "#ffb3c6" : "#d7ff82"));
                break;
            }
            case "buckler":
            case "sun_shield": {
                const sun = id === "sun_shield";
                circ(cx, cy, m * 0.36, sun ? "#e86a2c" : "#8c5c3c", sun ? "#ffd46b" : "#b8c2d4");
                circ(cx, cy, m * 0.24, sun ? "#ffb347" : "#a6714d");
                circ(cx, cy, m * 0.11, sun ? "#fff3a8" : "#dce3f0");
                break;
            }
            case "leather_cap":
                ctx.fillStyle = "#8f5e3c";
                ctx.beginPath(); ctx.arc(cx, cy + 5, 15, Math.PI, 0); ctx.fill();
                px(cx - 18, cy + 3, 36, 5, "#633f27");
                px(cx - 5, cy - 6, 10, 4, "#cfa07a");
                break;
            case "chainmail":
            case "glacier_armor": {
                const gl = id === "glacier_armor";
                px(cx - 22, 14, 44, h - 28, gl ? "#2d608c" : "#58637a");
                px(cx - 18, 18, 36, h - 36, gl ? "#6dc8ff" : "#8e9bb5");
                circ(cx, 15, 9, "#2a2638");
                for (let y = 28; y < h - 20; y += 10) for (let x = cx - 14; x <= cx + 14; x += 9) px(x, y, 4, 3, gl ? "#e8fbff" : "#d8e2f5");
                break;
            }
            case "spiked_collar":
                px(cx - 22, cy - 5, 44, 12, "#59536b");
                [-15, -5, 5, 15].forEach((dx) => {
                    ctx.fillStyle = "#e6edf8";
                    ctx.beginPath(); ctx.moveTo(cx + dx, cy - 14); ctx.lineTo(cx + dx - 4, cy - 4); ctx.lineTo(cx + dx + 4, cy - 4); ctx.fill();
                });
                break;
            case "banana":
                ctx.strokeStyle = "#ffd94a"; ctx.lineWidth = 8; ctx.lineCap = "round";
                ctx.beginPath(); ctx.arc(cx, cy - 8, 18, 0.45, 2.65); ctx.stroke();
                px(cx - 17, cy - 3, 4, 4, "#7a5328");
                break;
            case "garlic":
                circ(cx, cy + 3, 10, "#f2edf7", "#b8aec8");
                px(cx - 3, cy - 10, 6, 6, "#8fd474");
                line(cx, cy - 5, cx, cy + 11, 1.5, "#cbc2db");
                break;
            case "acorn_collar":
                circ(cx, cy + 3, 9, "#b8763e", "#5e391c");
                px(cx - 10, cy - 8, 20, 6, "#633e20");
                px(cx - 2, cy - 12, 4, 5, "#633e20");
                break;
            case "herb_pouch":
                line(cx, h - 10, cx, 14, 3, "#3c8c4a");
                circ(cx - 6, cy - 4, 6, "#6fe39b"); circ(cx + 6, cy - 2, 6, "#54c47d"); circ(cx, cy - 11, 6, "#98f5b8");
                px(cx - 5, cy + 8, 10, 5, "#c99b68");
                break;
            case "clover_charm":
                [[-5, -5], [5, -5], [-5, 5], [5, 5]].forEach(([dx, dy]) => circ(cx + dx, cy + dy, 5.5, "#5ce07a", "#ffd46b"));
                circ(cx, cy, 3, "#fff099");
                break;
            case "health_potion":
            case "poison_flask":
            case "stamina_potion":
            case "greater_elixir": {
                const col = id === "poison_flask" ? "#56db5e" : id === "stamina_potion" ? "#ffd454" : id === "greater_elixir" ? "#ff6ee0" : "#ff5470";
                px(cx - 5, 10, 10, 7, "#b88c5a");
                px(cx - 7, 16, 14, 4, "#dce6f5");
                circ(cx, cy + 7, m * 0.28, "#dce6f5", "#6c768f");
                circ(cx, cy + 8, m * 0.23, col);
                circ(cx - 4, cy + 4, 3, "#ffffffaa");
                break;
            }
            case "cauldron":
                circ(cx, cy + 6, 20, "#38344a", "#1e1b29");
                px(cx - 20, cy - 10, 40, 6, "#575170");
                px(cx - 16, cy - 8, 32, 5, "#68eb8c");
                circ(cx - 6, cy - 13, 3.5, "#98ffad"); circ(cx + 6, cy - 16, 4.5, "#c48aff");
                break;
            case "whetstone":
                px(cx - 12, cy - 7, 24, 14, "#7e889c");
                px(cx - 10, cy - 5, 20, 6, "#b7c2d6");
                px(cx + 4, cy - 9, 4, 4, "#ffffff");
                break;
            case "coal":
                circ(cx, cy + 2, 10, "#2d262e", "#ff6b38");
                circ(cx - 2, cy + 1, 5, "#ff7e3d");
                circ(cx + 2, cy + 3, 2.5, "#ffe47a");
                break;
            case "mana_orb":
                circ(cx, cy, 11, "#3f8cff", "#a8dcff");
                circ(cx - 3, cy - 3, 4.5, "#e6f8ff");
                break;
            case "flame_tome":
                px(cx - 18, cy - 20, 36, 40, "#8f2727");
                px(cx - 14, cy - 16, 29, 32, "#c93b2b");
                px(cx - 18, cy - 20, 6, 40, "#ffd46b");
                circ(cx + 2, cy, 8, "#ff9d42"); circ(cx + 2, cy + 1, 4, "#fff29c");
                break;
            case "phoenix_feather":
                line(cx - 6, h - 10, cx + 6, 10, 5, "#ff6830");
                line(cx - 4, h - 14, cx + 5, 12, 3, "#ffd25a");
                line(cx - 1, cy + 6, cx + 6, 12, 1.8, "#fff7c2");
                break;
            case "warhammer":
            case "titan_maul": {
                const big = id === "titan_maul";
                line(cx - 6, h - 10, cx - 6, 18, big ? 6 : 5, "#784a2a");
                px(cx - 22, 11, big ? 44 : 36, big ? 22 : 18, big ? "#464d63" : "#6c758c");
                px(cx - 19, 14, big ? 38 : 30, big ? 16 : 12, big ? "#aebbd6" : "#9aa6bf");
                px(cx - 8, 11, 5, big ? 22 : 18, "#ffd66b");
                break;
            }
            case "vampire_fang":
                ctx.fillStyle = "#f5f0fa";
                ctx.beginPath(); ctx.moveTo(cx - 7, cy - 10); ctx.lineTo(cx - 2, cy + 10); ctx.lineTo(cx + 2, cy - 6); ctx.fill();
                ctx.beginPath(); ctx.moveTo(cx + 1, cy - 10); ctx.lineTo(cx + 6, cy + 10); ctx.lineTo(cx + 10, cy - 6); ctx.fill();
                circ(cx - 2, cy + 9, 2.5, "#ff3b5c"); circ(cx + 6, cy + 11, 3, "#ff3b5c");
                break;
            case "frost_crystal":
                ctx.fillStyle = "#62cbff";
                ctx.beginPath(); ctx.moveTo(cx, cy - 13); ctx.lineTo(cx + 10, cy); ctx.lineTo(cx, cy + 13); ctx.lineTo(cx - 10, cy); ctx.closePath(); ctx.fill();
                ctx.fillStyle = "#dff8ff";
                ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 5, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 5, cy); ctx.closePath(); ctx.fill();
                break;
            case "horn_of_fury":
                ctx.strokeStyle = "#d9b382"; ctx.lineWidth = 7;
                ctx.beginPath(); ctx.arc(cx, cy - 4, 16, 0.3, 2.7); ctx.stroke();
                px(cx + 11, cy - 2, 7, 9, "#ffd66b");
                px(cx - 18, cy + 2, 5, 6, "#8c5a38");
                break;
            case "rusty_shield":
            case "steel_shield": {
                const c = id === "rusty_shield" ? "#a9714b" : "#aebbd6", e = id === "rusty_shield" ? "#6b4128" : "#515c78";
                const r = m * 0.36;
                const sp = (k, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(cx - r * k, cy - r * k); ctx.lineTo(cx + r * k, cy - r * k); ctx.lineTo(cx + r * k, cy + r * k * 0.2); ctx.lineTo(cx, cy + r * k * 1.2); ctx.lineTo(cx - r * k, cy + r * k * 0.2); ctx.fill(); };
                sp(1, e); sp(0.72, c); circ(cx, cy - r * 0.1, r * 0.2, "#ffd66b");
                break;
            }
            case "honey_jar":
            case "royal_honey":
                px(cx - 9, cy - 13, 18, 6, id === "royal_honey" ? "#ffd66b" : "#8c5a38");
                px(cx - 13, cy - 7, 26, 21, "#c97d17"); px(cx - 10, cy - 4, 20, 15, "#ffbb33"); px(cx - 7, cy - 2, 4, 9, "#ffe9a0");
                if (id === "royal_honey") { px(cx - 9, cy - 18, 4, 5, "#ffd66b"); px(cx - 2, cy - 19, 4, 6, "#ffd66b"); px(cx + 5, cy - 18, 4, 5, "#ffd66b"); }
                break;
            case "pepper_bomb":
            case "inferno_bomb":
                circ(cx - 2, cy + 3, m * 0.28, id === "pepper_bomb" ? "#c9362c" : "#34303f", "#ffb36b");
                line(cx + 5, cy - 6, cx + 11, cy - 13, 3, "#d9b382");
                circ(cx + 12, cy - 14, 3.5, "#ffd25a"); circ(cx + 12, cy - 14, 1.6, "#fff7c2");
                circ(cx - 6, cy, 3, "#ffffff66");
                break;
            case "iron_boots":
            case "wind_boots": {
                const c = id === "iron_boots" ? "#8d99b5" : "#4fcf9a";
                for (const ox of [-13, 5]) { px(cx + ox, cy - 13, 9, 20, c); px(cx + ox, cy + 5, 14, 8, c); px(cx + ox, cy + 11, 14, 3, "#2a2436"); px(cx + ox, cy - 13, 9, 4, "#ffd66b"); }
                if (id === "wind_boots") { line(cx - 22, cy - 2, cx - 16, cy - 2, 2, "#d8fff0"); line(cx - 22, cy + 6, cx - 16, cy + 6, 2, "#d8fff0"); }
                break;
            }
            case "crystal_vial":
            case "mana_elixir": {
                const c = id === "mana_elixir" ? "#3f8cff" : "#8ce8ff";
                px(cx - 4, cy - 15, 8, 5, "#b88c5a"); px(cx - 6, cy - 10, 12, 24, "#dce6f5"); px(cx - 4, cy - 3, 8, 15, c); px(cx - 3, cy - 8, 2, 14, "#ffffff");
                if (id === "mana_elixir") { circ(cx + 10, cy - 7, 2.5, "#b8e4ff"); circ(cx - 10, cy + 3, 2, "#b8e4ff"); }
                break;
            }
            case "oak_staff":
            case "druid_staff":
                line(cx, h - 8, cx, 16, 5, "#8a5a32");
                line(cx, 17, cx - 7, 9, 4, "#8a5a32"); line(cx, 17, cx + 7, 9, 4, "#8a5a32");
                circ(cx, 11, 5, id === "druid_staff" ? "#7dff9b" : "#a8e870", "#2f6b3a");
                if (id === "druid_staff") { circ(cx - 8, 20, 3.5, "#5fd07a"); circ(cx + 8, 26, 3.5, "#5fd07a"); }
                break;
            case "silver_ring":
            case "lucky_ring": {
                const c = id === "silver_ring" ? "#d6dcea" : "#ffd66b";
                ctx.strokeStyle = c; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy + 3, m * 0.23, 0, Math.PI * 2); ctx.stroke();
                circ(cx, cy - m * 0.23 + 1, 4.5, id === "silver_ring" ? "#6ec6ff" : "#5fe08a", "#ffffff");
                break;
            }
            case "bone_amulet":
                line(cx - 12, cy - 14, cx, cy, 2, "#c9a27a"); line(cx + 12, cy - 14, cx, cy, 2, "#c9a27a");
                circ(cx, cy + 5, 8, "#efe6d2", "#8d8068"); px(cx - 5, cy + 2, 3, 4, "#3b3228"); px(cx + 2, cy + 2, 3, 4, "#3b3228"); px(cx - 3, cy + 9, 6, 2, "#3b3228");
                break;
            case "amber_gem":
                ctx.fillStyle = "#e8901f"; ctx.beginPath(); ctx.moveTo(cx - 7, cy - 12); ctx.lineTo(cx + 7, cy - 12); ctx.lineTo(cx + 13, cy); ctx.lineTo(cx, cy + 13); ctx.lineTo(cx - 13, cy); ctx.fill();
                px(cx - 5, cy - 8, 6, 9, "#ffd477");
                break;
            case "steel_gloves":
                px(cx - 11, cy - 6, 20, 17, "#9aa6bf");
                for (let i = 0; i < 4; i++) px(cx - 11 + i * 5, cy - 14, 4, 10, "#bac6de");
                px(cx + 9, cy - 1, 6, 9, "#bac6de"); px(cx - 11, cy + 11, 20, 5, "#515c78");
                break;
            case "vampire_blade":
                line(cx, h - 9, cx, h - 22, 5, "#3b2430");
                ctx.fillStyle = "#d9304f"; ctx.beginPath(); ctx.moveTo(cx - 5, h - 23); ctx.lineTo(cx - 3, 16); ctx.lineTo(cx + 8, 8); ctx.lineTo(cx + 4, h - 23); ctx.fill();
                line(cx - 12, h - 26, cx, h - 21, 4, "#7b1f3a"); line(cx + 12, h - 26, cx, h - 21, 4, "#7b1f3a"); circ(cx, h - 7, 3.5, "#ff6b81");
                break;
            case "frost_bow":
                ctx.strokeStyle = "#7fd8ff"; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx - 6, cy, m * 0.38, -1.15, 1.15); ctx.stroke();
                line(cx - 6 + m * 0.155, cy - m * 0.345, cx - 6 + m * 0.155, cy + m * 0.345, 1.5, "#ffffff");
                line(cx - 14, cy, cx + 20, cy, 2.5, "#dff8ff"); circ(cx + 21, cy, 3, "#ffffff", "#62cbff");
                break;
            case "plague_cauldron":
                circ(cx, cy + 6, m * 0.3, "#2f2a3c", "#5b5470"); px(cx - m * 0.32, cy - m * 0.14, m * 0.64, m * 0.09, "#7a4fb0");
                circ(cx - 9, cy - m * 0.2, 5, "#9dff5c"); circ(cx + 7, cy - m * 0.27, 3.5, "#c58aff"); circ(cx + 1, cy + 7, 6, "#e8e0d0"); px(cx - 2, cy + 5, 2, 3, "#222"); px(cx + 3, cy + 5, 2, 3, "#222");
                break;
            case "thunder_maul":
                line(cx, h - 9, cx, 22, 6, "#5b4632");
                px(cx - 22, 10, 44, 22, "#5a6288"); px(cx - 19, 13, 38, 16, "#8e98c4");
                line(cx + 4, 13, cx - 4, 22, 3, "#ffe95c"); line(cx - 4, 22, cx + 3, 21, 3, "#ffe95c"); line(cx + 3, 21, cx - 3, 30, 3, "#ffe95c");
                break;
            case "solar_armor":
                px(cx - 22, cy - 20, 12, 12, "#ffb648"); px(cx + 10, cy - 20, 12, 12, "#ffb648");
                px(cx - 16, cy - 16, 32, 36, "#d9622b"); px(cx - 12, cy - 12, 24, 28, "#ffb648");
                circ(cx, cy, 7, "#fff2a8", "#ff7a2b");
                break;
            case "relic_sniper":
            case "relic_bramble":
            case "relic_plague":
            case "relic_philosopher":
            case "relic_solaris":
            case "relic_astral":
            case "relic_bloodrage":
            case "relic_bastion": {
                const rc = id.includes("sniper") || id.includes("bramble") ? "#6fe39b"
                    : id.includes("plague") || id.includes("philosopher") ? "#c58aff"
                    : id.includes("solaris") || id.includes("astral") ? "#ff945e" : "#ff6b81";
                circ(cx, cy, Math.min(15, m * 0.36), "#2e2440", "#ffd66b");
                circ(cx, cy, Math.min(10, m * 0.24), rc);
                // 유물마다 다른 문양
                const ink = "#1f1830";
                if (id === "relic_sniper") { line(cx - 8, cy, cx + 8, cy, 2, ink); line(cx, cy - 8, cx, cy + 8, 2, ink); circ(cx, cy, 2.5, "#fff8d6"); }
                else if (id === "relic_bramble") { for (const [a, b] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) line(cx, cy, cx + a, cy + b, 2.5, ink); }
                else if (id === "relic_plague") { circ(cx, cy - 2, 5, "#e8e0d0"); px(cx - 3, cy - 3, 2, 2, ink); px(cx + 1, cy - 3, 2, 2, ink); px(cx - 2, cy + 3, 4, 3, "#e8e0d0"); }
                else if (id === "relic_philosopher") { ctx.fillStyle = "#ff4f6d"; ctx.beginPath(); ctx.moveTo(cx, cy - 7); ctx.lineTo(cx + 6, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx - 6, cy); ctx.fill(); }
                else if (id === "relic_solaris") { for (let k = 0; k < 8; k++) line(cx, cy, cx + Math.cos(k * Math.PI / 4) * 8, cy + Math.sin(k * Math.PI / 4) * 8, 1.5, "#fff29c"); circ(cx, cy, 4, "#fff29c"); }
                else if (id === "relic_astral") { for (const [a, b, r] of [[-4, -3, 2.5], [5, -4, 1.8], [2, 5, 2.2]]) circ(cx + a, cy + b, r, "#ffffff"); }
                else if (id === "relic_bloodrage") { line(cx - 6, cy + 6, cx + 6, cy - 6, 3, "#fff8d6"); line(cx - 6, cy - 6, cx + 6, cy + 6, 3, "#fff8d6"); }
                else { px(cx - 6, cy - 6, 12, 8, "#fff8d6"); px(cx - 3, cy + 2, 6, 4, "#fff8d6"); }
                break;
            }
            default: {
                const def = ITEMS[id];
                const rar = def ? RARITY[def.rarity] : RARITY.common;
                const tags = def ? def.tags : [];
                const mainCol = tags.includes("fire") ? "#ff8a4c"
                    : tags.includes("alchemy") ? "#62e396"
                    : tags.includes("magic") ? "#6ec6ff"
                    : tags.includes("nature") ? "#a8e870"
                    : tags.includes("armor") ? "#8fa8d4"
                    : tags.includes("weapon") ? "#ff7a8a" : rar.col;
                if (tags.includes("weapon")) {
                    line(cx, h - 9, cx, 11, 6, "#3b2c24");
                    line(cx, h - 22, cx, 11, 4.5, mainCol);
                    line(cx - 10, h - 21, cx + 10, h - 21, 4, "#ffd66b");
                    circ(cx, h - 8, 3, "#ffd66b");
                } else if (tags.includes("armor")) {
                    circ(cx, cy, m * 0.34, mainCol, rar.col);
                    circ(cx, cy, m * 0.2, "#242034");
                    circ(cx, cy, m * 0.1, "#ffd66b");
                } else if (tags.includes("alchemy")) {
                    px(cx - 5, 10, 10, 6, "#b88c5a");
                    circ(cx, cy + 5, m * 0.28, "#dce6f5", "#6c768f");
                    circ(cx, cy + 6, m * 0.22, mainCol);
                    circ(cx - 3, cy + 2, 2.5, "#ffffffaa");
                } else {
                    circ(cx, cy, m * 0.28, mainCol, rar.col);
                    circ(cx - 3, cy - 3, m * 0.1, "#ffffffaa");
                }
                break;
            }
        }
        ctx.restore();
    }

    const TRIM_CACHE = {};
    function getTrimmedIcon(id) {
        if (TRIM_CACHE[id]) return TRIM_CACHE[id];
        const src = getCachedIcon(id, 0);
        if (!src) return null;
        const d = src.getContext("2d").getImageData(0, 0, src.width, src.height).data;
        let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1;
        for (let y = 0; y < src.height; y++) {
            for (let x = 0; x < src.width; x++) {
                if (d[(y * src.width + x) * 4 + 3] < 40) continue;
                x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
            }
        }
        if (x1 < 0) return src;
        const c = document.createElement("canvas");
        c.width = x1 - x0 + 1; c.height = y1 - y0 + 1;
        c.lw = c.width / 2; c.lh = c.height / 2;
        c.getContext("2d").drawImage(src, -x0, -y0);
        return (TRIM_CACHE[id] = c);
    }

    function getCachedIcon(id, rot) {
        const sh = getRotShape(id, rot);
        const w = sh.w * CELL, h = sh.h * CELL;
        const key = id + ":" + rot;
        if (ICON_CACHE[key]) return ICON_CACHE[key];
        if (typeof document === "undefined") return null;
        const c = document.createElement("canvas");
        c.width = w * 2; c.height = h * 2; c.lw = w; c.lh = h;
        const g = c.getContext("2d");
        g.scale(2, 2);
        g.imageSmoothingQuality = "high";
        const baseSh = getRotShape(id, 0);
        const bw = baseSh.w * CELL, bh = baseSh.h * CELL;
        g.save();
        g.translate(w / 2, h / 2);
        g.rotate(((rot | 0) % 4) * Math.PI / 2);
        g.translate(-bw / 2, -bh / 2);
        if (ready(id)) g.drawImage(IMG[id], 0, 0, bw, bh);
        else drawItemArt(g, id, bw, bh); // 그림을 읽기 전 임시 표시
        g.restore();
        return (ICON_CACHE[key] = c);
    }

    // ----------------------------------------------------------------
    // 4. 격자 검사 · 별(★) 시너지 · 조합 실선 엔진
    // ----------------------------------------------------------------
    function buildBagMap(bags) {
        // 9x7 각 칸을 점유한 가방 인스턴스 반환
        const map = Array.from({ length: GH }, () => Array(GW).fill(null));
        for (const b of bags) {
            const sh = getRotShape(b.itemId, b.rot);
            for (const [dx, dy] of sh.cells) {
                const gx = b.x + dx, gy = b.y + dy;
                if (gx >= 0 && gx < GW && gy >= 0 && gy < GH) map[gy][gx] = b;
            }
        }
        return map;
    }

    function buildItemMap(items, ignoreUid) {
        const map = Array.from({ length: GH }, () => Array(GW).fill(null));
        for (const it of items) {
            if (it.uid === ignoreUid || !it.inGrid) continue;
            const sh = getRotShape(it.itemId, it.rot);
            for (const [dx, dy] of sh.cells) {
                const gx = it.x + dx, gy = it.y + dy;
                if (gx >= 0 && gx < GW && gy >= 0 && gy < GH) map[gy][gx] = it;
            }
        }
        return map;
    }

    function checkPlacement(itemId, rot, gx, gy, bags, items, ignoreUid) {
        const def = ITEMS[itemId];
        const sh = getRotShape(itemId, rot);
        const bagMap = buildBagMap(bags.filter((b) => b.uid !== ignoreUid));
        const itemMap = buildItemMap(items, ignoreUid);
        const overlaps = new Set();
        for (const [dx, dy] of sh.cells) {
            const cx = gx + dx, cy = gy + dy;
            if (cx < 0 || cx >= GW || cy < 0 || cy >= GH) return { ok: false, reason: "격자 밖" };
            if (def.isBag) {
                if (bagMap[cy][cx]) return { ok: false, reason: "다른 가방과 겹침" };
            } else {
                if (!bagMap[cy][cx]) return { ok: false, reason: "가방 칸 위가 아님" };
                if (itemMap[cy][cx]) overlaps.add(itemMap[cy][cx]);
            }
        }
        if (!def.isBag && overlaps.size > 1) return { ok: false, reason: "여러 아이템과 겹침" };
        return { ok: true, swapItem: overlaps.size === 1 ? [...overlaps][0] : null };
    }

    // 한 아이템의 별(★) 충족 수와 좌표 목록 계산
    function evalStars(inst, itemMap) {
        const def = ITEMS[inst.itemId];
        const sh = getRotShape(inst.itemId, inst.rot);
        const list = [];
        const seenUids = new Set();
        let activeCount = 0;
        for (const [sx, sy] of sh.stars) {
            const gx = inst.x + sx, gy = inst.y + sy;
            let hit = false, target = null;
            if (gx >= 0 && gx < GW && gy >= 0 && gy < GH) {
                if (inst.itemId === "spear") {
                    // 창은 앞칸이 비어있을 때 시너지 활성!
                    hit = !itemMap[gy][gx];
                } else {
                    target = itemMap[gy][gx];
                    if (target && target.uid !== inst.uid) {
                        const tdef = ITEMS[target.itemId];
                        if (def.starTag === "any" || (tdef && tdef.tags.includes(def.starTag))) {
                            hit = true;
                            if (!seenUids.has(target.uid)) {
                                seenUids.add(target.uid);
                                activeCount++;
                            }
                        }
                    }
                }
            } else if (inst.itemId === "spear") {
                hit = true;
            }
            if (inst.itemId === "spear" && hit) activeCount = 1;
            list.push({ gx, gy, hit, target });
        }
        return { count: activeCount, list };
    }

    // 현재 가방 안에서 맞닿아 있는 조합 가능 쌍 찾기 (중복 사용 제외)
    function findCraftPairs(items) {
        const placed = items.filter((it) => it.inGrid);
        const cellSets = new Map();
        for (const it of placed) {
            const sh = getRotShape(it.itemId, it.rot);
            cellSets.set(it.uid, sh.cells.map(([dx, dy]) => [it.x + dx, it.y + dy]));
        }
        const areAdj = (a, b) => {
            const ca = cellSets.get(a.uid), cb = cellSets.get(b.uid);
            for (const [ax, ay] of ca) {
                for (const [bx, by] of cb) {
                    if (Math.abs(ax - bx) + Math.abs(ay - by) === 1) return true;
                }
            }
            return false;
        };
        const used = new Set(), pairs = [];
        for (let i = 0; i < placed.length; i++) {
            for (let j = i + 1; j < placed.length; j++) {
                const A = placed[i], B = placed[j];
                if (used.has(A.uid) || used.has(B.uid)) continue;
                if (!areAdj(A, B)) continue;
                const rec = RECIPES.find((r) => (r.a === A.itemId && r.b === B.itemId) || (r.a === B.itemId && r.b === A.itemId));
                if (rec) {
                    used.add(A.uid); used.add(B.uid);
                    pairs.push({ a: A, b: B, out: rec.out });
                }
            }
        }
        return pairs;
    }

    // ----------------------------------------------------------------
    // 5. 실시간 전투 엔진 (스태미나 · 쿨타임 · 열기/독/행운/가시/재생/마나/힘 · 피로도 · 기여도 미터기)
    // ----------------------------------------------------------------
    function createFighter(name, classId, round, bags, items, isEnemy) {
        const maxHp = 56 + round * 16;
        let maxStam = 5.0;
        const bagMap = buildBagMap(bags);
        const placed = items.filter((it) => it.inGrid);
        const itemMap = buildItemMap(placed);

        const f = {
            name, classId, isEnemy: !!isEnemy,
            maxHp, hp: maxHp, block: 0,
            maxStam, stam: maxStam, stamRegen: 1.05,
            buffs: { heat: 0, luck: 0, thorns: 0, regen: 0, mana: 0, empower: 0 },
            debuffs: { poison: 0, chill: 0 },
            tacticUsed: false,
            revived: false,
            berserkTriggered: false,
            poisonTick: 0, regenTick: 0,
            bagMap, bags, items: [],
            stats: {}, // uid -> { uid, itemId, name, dmg, block, heal, triggers }
        };

        // 가방 보너스 합산
        for (const b of bags) {
            const bdef = ITEMS[b.itemId];
            if (!bdef || !bdef.bagBonus) continue;
            if (bdef.bagBonus.maxStamina) { f.maxStam += bdef.bagBonus.maxStamina; f.stam = f.maxStam; }
            if (bdef.bagBonus.startMana) f.buffs.mana += bdef.bagBonus.startMana;
        }

        // 각 배치 아이템 전투 유닛화 + 인접 패시브 계산
        for (const it of placed) {
            const def = ITEMS[it.itemId];
            if (!def) continue;
            const stars = evalStars(it, itemMap);
            const sh = getRotShape(it.itemId, it.rot);

            // 어떤 가방 칸 위에 놓여 있는지 조사
            let inRanger = false, inAlch = false, inPyro = false, inConduit = false, inBerserk = false, inPotionBelt = false;
            for (const [dx, dy] of sh.cells) {
                const bg = bagMap[it.y + dy] && bagMap[it.y + dy][it.x + dx];
                if (!bg) continue;
                const bd = ITEMS[bg.itemId];
                if (bd && bd.bagBonus) {
                    if (bd.bagBonus.critBonus) inRanger = true;
                    if (bd.bagBonus.alchHaste) inAlch = true;
                    if (bd.bagBonus.pyroHeat) inPyro = true;
                    if (bd.bagBonus.conduit) inConduit = true;
                    if (bd.bagBonus.berserkForge) inBerserk = true;
                    if (bd.bagBonus.potionExtraHeal) inPotionBelt = true;
                }
            }

            // 맞닿은 다른 아이템 목록 (숫돌, 독병, 질풍물약, 석탄, 마나구슬 등 인접 효과용)
            const adjItems = [];
            const seenAdj = new Set();
            for (const [dx, dy] of sh.cells) {
                const cx = it.x + dx, cy = it.y + dy;
                for (const [ox, oy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                    const nx = cx + ox, ny = cy + oy;
                    if (nx >= 0 && nx < GW && ny >= 0 && ny < GH && itemMap[ny][nx] && itemMap[ny][nx].uid !== it.uid) {
                        const nb = itemMap[ny][nx];
                        if (!seenAdj.has(nb.uid)) { seenAdj.add(nb.uid); adjItems.push(nb); }
                    }
                }
            }

            // 시작 효과 적립
            if (def.startBlock) {
                let sb = def.startBlock;
                if (it.itemId === "leather_cap") sb += stars.count * 5;
                if (inBerserk && def.tags.includes("armor")) sb += 4;
                f.block += sb;
            } else if (inBerserk && def.tags.includes("armor")) {
                f.block += 4;
            }
            if (def.startThorns) f.buffs.thorns += def.startThorns;
            if (it.itemId === "thorn_whip") f.buffs.thorns += stars.count;
            if (def.startLuck) f.buffs.luck += def.startLuck + (it.itemId === "clover_charm" ? stars.count : 0);
            if (def.startRegen) f.buffs.regen += def.startRegen + (it.itemId === "herb_pouch" ? stars.count : 0);
            if (def.startHeat) f.buffs.heat += def.startHeat;
            if (it.itemId === "flame_tome") f.buffs.heat += stars.count;
            if (def.startMana) f.buffs.mana += def.startMana;
            if (it.itemId === "coal" || it.itemId === "frost_crystal") {
                for (const nb of adjItems) {
                    if (ITEMS[nb.itemId].tags.includes("armor")) f.block += 4;
                }
            }
            if (it.itemId === "horn_of_fury") {
                for (const nb of adjItems) {
                    if (ITEMS[nb.itemId].tags.includes("weapon")) f.block += 3;
                }
            }

            // 무기 인접 보너스 합산
            let flatBonusDmg = (inBerserk && def.tags.includes("weapon")) ? 2 : 0;
            let bonusCrit = (def.crit || 0) + (inRanger && def.tags.includes("weapon") ? 12 : 0);
            let stamMul = 1, adjPoisonChance = 0, adjManaChance = 0, adjLifesteal = 0, critMultBonus = 0, forcePerfectAcc = false;
            for (const nb of adjItems) {
                const nd = ITEMS[nb.itemId];
                if (!nd) continue;
                if (def.tags.includes("weapon")) {
                    if (nd.buffAdjWeaponDmg) flatBonusDmg += nd.buffAdjWeaponDmg;
                    if (nb.itemId === "spiked_collar" || nb.itemId === "coal") flatBonusDmg += 1;
                    if (nb.itemId === "acorn_collar") bonusCrit += 5;
                    if (nb.itemId === "poison_flask") adjPoisonChance += 0.3;
                    if (nb.itemId === "stamina_potion") stamMul *= 0.9;
                    if (nb.itemId === "vampire_fang" || nb.itemId === "relic_bloodrage") adjLifesteal += 2;
                    if (nb.itemId === "relic_sniper") { critMultBonus += 0.45; forcePerfectAcc = true; flatBonusDmg += 2; }
                }
                if (nb.itemId === "mana_orb") adjManaChance += 0.35;
            }
            if (it.itemId === "wooden_sword") flatBonusDmg += stars.count * 1;
            if (it.itemId === "hero_sword") flatBonusDmg += stars.count * 1;
            if (it.itemId === "battle_axe" || it.itemId === "warhammer" || it.itemId === "titan_maul") flatBonusDmg += stars.count * 2;
            if (it.itemId === "fire_wand") flatBonusDmg += stars.count * 2;
            if (it.itemId === "flame_tome") flatBonusDmg += stars.count * 3;
            if (it.itemId === "pepper_bomb") flatBonusDmg += stars.count;
            if (it.itemId === "shortbow") bonusCrit += stars.count * 10;

            let baseHaste = 1.0;
            if (inConduit) baseHaste += 0.12;
            if (inAlch && (def.tags.includes("alchemy") || def.tags.includes("nature"))) baseHaste += 0.15;
            if (def.tags.includes("alchemy") && adjItems.some((nb) => nb.itemId === "relic_plague")) baseHaste += 0.15;
            if (it.itemId === "dagger") baseHaste += stars.count * 0.08;
            if (it.itemId === "banana") baseHaste += stars.count * 0.10;
            if (it.itemId === "iron_boots") baseHaste += stars.count * 0.10;
            if (it.itemId === "cauldron") baseHaste += stars.count * 0.12;

            f.stats[it.uid] = { uid: it.uid, itemId: it.itemId, name: def.name, dmg: 0, block: def.startBlock || 0, heal: 0, triggers: 0 };
            f.items.push({
                uid: it.uid, itemId: it.itemId, def,
                x: it.x, y: it.y, rot: it.rot,
                stars: stars.count,
                cd: def.cd || 0,
                timer: def.cd ? (0.15 + ((it.x * 3 + it.y * 5) % 7) * 0.06) : 0, // 동시 발동 약간 분산
                usesLeft: def.uses || 0,
                flatBonusDmg, bonusCrit, stamMul, adjPoisonChance, adjManaChance,
                adjLifesteal, critMultBonus, forcePerfectAcc, inPotionBelt,
                baseHaste, inPyro,
                flash: 0,
            });
        }
        return f;
    }

    function tryRevive(dst, events) {
        // 불사조 깃털 부활 체크
        if (dst.hp <= 0 && !dst.revived) {
            const pf = dst.items.find((u) => u.itemId === "phoenix_feather");
            if (pf) {
                dst.revived = true;
                const healAmt = Math.round(dst.maxHp * 0.32);
                dst.hp = healAmt;
                dst.buffs.heat += 5;
                dst.stats[pf.uid].heal += healAmt;
                dst.stats[pf.uid].triggers++;
                pf.flash = 0.6;
                if (events) events.push({ kind: "revive", toEnemy: dst.isEnemy, text: "불사조 부활!" });
            }
        }
    }

    function dealDamage(src, dst, amount, statObj, isDirectWeapon, events) {
        let dmg = Math.max(0, Math.round(amount));
        if (dmg <= 0) return 0;
        // 가죽 투구 피해 완화
        const capCount = dst.items.filter((u) => u.itemId === "leather_cap").length;
        if (capCount > 0 && isDirectWeapon) dmg = Math.max(1, Math.round(dmg * Math.pow(0.88, capCount)));

        let absorbed = 0;
        if (dst.block > 0) {
            absorbed = Math.min(dst.block, dmg);
            dst.block -= absorbed;
            dmg -= absorbed;
        }
        if (dmg > 0) {
            dst.hp = Math.max(0, dst.hp - dmg);
        }
        const total = absorbed + dmg;
        if (statObj) statObj.dmg += total;
        if (events) events.push({ kind: "hit", toEnemy: dst.isEnemy, dmg, absorbed });

        // 근접/무기 피격 시 가시 & 태양열 방패 반사
        if (isDirectWeapon && dst.hp > 0) {
            if (dst.buffs.thorns > 0) {
                const td = Math.min(dst.buffs.thorns, 12);
                const shAbs = Math.min(src.block, td);
                src.block -= shAbs;
                src.hp = Math.max(0, src.hp - (td - shAbs));
            }
            for (const u of dst.items) {
                if (u.def.reflectFire) {
                    const rf = u.def.reflectFire;
                    const sa = Math.min(src.block, rf);
                    src.block -= sa;
                    src.hp = Math.max(0, src.hp - (rf - sa));
                    dst.stats[u.uid].dmg += rf;
                }
            }
        }

        tryRevive(dst, events);
        tryRevive(src, events);
        return total;
    }

    function applyHeal(f, amt, statObj, events) {
        const v = Math.max(0, Math.round(amt));
        if (v <= 0 || f.hp <= 0) return;
        const actual = Math.min(f.maxHp - f.hp, v);
        f.hp += actual;
        if (statObj) statObj.heal += actual;
        if (actual > 0 && events) events.push({ kind: "heal", toEnemy: f.isEnemy, val: actual });
    }

    function applyBlock(f, amt, statObj) {
        const v = Math.max(0, Math.round(amt));
        if (v <= 0) return;
        f.block += v;
        if (statObj) statObj.block += v;
    }

    function useTactic(f, foe, events) {
        if (f.tacticUsed || f.hp <= 0) return false;
        f.tacticUsed = true;
        if (f.classId === "ranger") {
            f.buffs.luck += 3;
            f.stam = Math.min(f.maxStam, f.stam + 2.5);
            for (const u of f.items) if (u.cd > 0 && u.def.tags.includes("weapon")) u.timer += u.cd * 0.45;
            if (events) events.push({ kind: "tactic", toEnemy: f.isEnemy, text: "매의 일제사격!" });
        } else if (f.classId === "alchemist") {
            applyHeal(f, 18, null, events);
            f.debuffs.poison = Math.max(0, f.debuffs.poison - 3);
            foe.debuffs.poison += 4;
            if (events) events.push({ kind: "tactic", toEnemy: f.isEnemy, text: "비상 영약 투척!" });
        } else if (f.classId === "berserker") {
            applyBlock(f, 16, null);
            f.buffs.empower += 2;
            f.stam = Math.min(f.maxStam, f.stam + 2.0);
            if (events) events.push({ kind: "tactic", toEnemy: f.isEnemy, text: "강철의 포효!" });
        } else {
            f.buffs.heat += 3;
            f.buffs.mana += 2;
            dealDamage(f, foe, 7 + f.buffs.heat * 1.4, null, false, events);
            if (events) events.push({ kind: "tactic", toEnemy: f.isEnemy, text: "과열 폭발!" });
        }
        return true;
    }

    function stepCombat(battle, dt, rng) {
        if (battle.done) return;
        battle.time += dt;
        // 친구 대전(duel)에서는 두 화면 모두 같은 사람을 P 로 두고 계산해야 결과가 같음 (flip = 내가 E)
        const P = battle.flip ? battle.enemy : battle.player, E = battle.flip ? battle.player : battle.enemy, ev = battle.events;

        for (const f of [P, E]) {
            const foe = f === P ? E : P;
            if (f.hp <= 0 || foe.hp <= 0) break;

            // 강철전사 고유 패시브: 체력 50% 이하 도달 시 1회 광전사 각성(힘 +3, 방어 +8)
            if (f.classId === "berserker" && !f.berserkTriggered && f.hp <= f.maxHp * 0.5) {
                f.berserkTriggered = true;
                f.buffs.empower += 3;
                applyBlock(f, 8, null);
                ev.push({ kind: "tactic", toEnemy: f.isEnemy, text: "광전사 각성! (힘+3)" });
            }

            // 스태미나 회복 (열기가 높으면 스태미나 회복도 소폭 가속, 냉기는 발동 속도를 감속)
            const chillPenalty = Math.max(0.45, 1 - (f.debuffs.chill || 0) * 0.035);
            const heatMul = (1 + Math.min(2.2, f.buffs.heat * 0.025)) * chillPenalty;
            f.stam = Math.min(f.maxStam, f.stam + f.stamRegen * (1 + f.buffs.heat * 0.012) * dt);

            // 재생 & 독 2초 주기 틱
            f.regenTick += dt;
            if (f.regenTick >= 2.0) {
                f.regenTick -= 2.0;
                if (f.buffs.regen > 0) applyHeal(f, f.buffs.regen, null, ev);
            }
            f.poisonTick += dt;
            if (f.poisonTick >= 2.0) {
                f.poisonTick -= 2.0;
                if (f.debuffs.poison > 0) {
                    // 방어도가 높으면 독 피해의 최대 35%까지 완충
                    let pd = f.debuffs.poison;
                    if (f.block > 0) {
                        const blkAbs = Math.min(f.block, Math.floor(pd * 0.35));
                        f.block -= blkAbs;
                        pd -= blkAbs;
                    }
                    f.hp = Math.max(0, f.hp - pd);
                    ev.push({ kind: "poison", toEnemy: f.isEnemy, dmg: pd });
                    tryRevive(f, ev);
                    // 독 피해 기여도는 적의 독 아이템에 분배
                    const pSrcs = foe.items.filter((u) => u.def.inflictPoison || (u.def.onHit && u.def.onHit.poison));
                    if (pSrcs.length) {
                        const share = pd / pSrcs.length;
                        pSrcs.forEach((u) => { foe.stats[u.uid].dmg += share; });
                    }
                }
            }

            // 각 아이템 업데이트
            for (const u of f.items) {
                if (f.hp <= 0 || foe.hp <= 0) break;
                if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
                const def = u.def, st = f.stats[u.uid];

                // 조건부 즉시 물약 (uses > 0)
                if (u.usesLeft > 0) {
                    let fireNow = false;
                    if (def.triggerHpPct && (f.hp / f.maxHp) * 100 <= def.triggerHpPct) fireNow = true;
                    if (def.triggerStamLow && f.stam <= def.triggerStamLow) fireNow = true;
                    if (fireNow) {
                        u.usesLeft--;
                        u.flash = 0.45; st.triggers++;
                        if (def.heal) applyHeal(f, def.heal + (u.itemId === "health_potion" ? u.stars * 6 : 0) + (u.inPotionBelt ? 4 : 0), st, ev);
                        if (def.stamGain) f.stam = Math.min(f.maxStam, f.stam + def.stamGain);
                        if (def.regenGain) f.buffs.regen += def.regenGain;
                        if (def.empowerGain) f.buffs.empower += def.empowerGain;
                        if (def.cleanse) {
                            f.debuffs.poison = Math.max(0, f.debuffs.poison - def.cleanse);
                            f.debuffs.chill = Math.max(0, (f.debuffs.chill || 0) - def.cleanse);
                        }
                        ev.push({ kind: "potion", toEnemy: f.isEnemy, itemId: u.itemId });
                    }
                    continue;
                }

                if (!u.cd) continue;
                u.timer += dt * u.baseHaste * heatMul;
                if (u.timer < u.cd) continue;
                u.timer -= u.cd;

                // 무기 스태미나 체크
                const stamCost = (def.stam || 0) * u.stamMul;
                if (stamCost > 0 && f.stam < stamCost) {
                    ev.push({ kind: "no_stam", toEnemy: f.isEnemy, x: u.x, y: u.y });
                    continue;
                }
                if (stamCost > 0) f.stam -= stamCost;

                u.flash = 0.36;
                st.triggers++;

                // 화로 가방 열기 확률 & 인접 마나구슬 확률
                if (u.inPyro && (def.tags.includes("fire") || def.tags.includes("magic")) && rng() < 0.35) f.buffs.heat += 1;
                if (u.adjManaChance > 0 && rng() < u.adjManaChance) f.buffs.mana += 1;

                // 공격 처리
                if (def.dmg) {
                    let manaReady = true;
                    if (def.manaCost) {
                        if (f.buffs.mana >= def.manaCost) f.buffs.mana -= def.manaCost;
                        else { manaReady = false; f.buffs.mana += 1; }
                    }
                    const acc = u.forcePerfectAcc ? 100 : Math.min(100, (def.acc || 90) + f.buffs.luck * 4);
                    if (rng() * 100 <= acc) {
                        const empScale = def.scaleEmpower || 1;
                        let roll = def.dmg[0] + rng() * (def.dmg[1] - def.dmg[0]) + u.flatBonusDmg + f.buffs.empower * empScale;
                        if (!manaReady) roll *= 0.5;
                        const oh = def.onHit;
                        if (oh) {
                            if (oh.manaSpend && f.buffs.mana >= oh.manaSpend) {
                                f.buffs.mana -= oh.manaSpend;
                                roll += oh.manaBonusDmg || 0;
                            }
                            if (oh.scaleThorns) roll += f.buffs.thorns * oh.scaleThorns;
                            if (oh.scaleHeat) roll += f.buffs.heat * oh.scaleHeat;
                            if (oh.scaleDualTemp) roll += (f.buffs.heat + (foe.debuffs.chill || 0)) * oh.scaleDualTemp;
                            if (oh.bonusVsPoisonPct) roll += foe.debuffs.poison * (oh.bonusVsPoisonPct / 100);
                        }
                        if (def.stripBlock) {
                            const strip = def.stripBlock + (u.itemId === "spear" && u.stars > 0 ? 6 : 0);
                            const sAmt = Math.min(foe.block, strip);
                            foe.block -= sAmt;
                            st.dmg += sAmt;
                        }
                        const critPct = Math.min(95, u.bonusCrit + f.buffs.luck * 4);
                        const isCrit = rng() * 100 < critPct;
                        if (isCrit) roll *= (1.85 + (u.critMultBonus || 0));
                        dealDamage(f, foe, roll, st, true, ev);
                        ev.push({ kind: isCrit ? "crit" : "attack", fromEnemy: f.isEnemy, itemId: u.itemId, ux: u.x, uy: u.y });

                        if (u.adjLifesteal > 0) applyHeal(f, u.adjLifesteal, st, ev);
                        if (oh) {
                            if (oh.poison) foe.debuffs.poison += oh.poison;
                            if (oh.chillEnemy) foe.debuffs.chill = (foe.debuffs.chill || 0) + oh.chillEnemy;
                            if (oh.heat) f.buffs.heat += oh.heat;
                            if (oh.manaGain) f.buffs.mana += oh.manaGain;
                            if (oh.thorns) f.buffs.thorns += oh.thorns;
                            if (oh.luck) f.buffs.luck += oh.luck;
                            if (oh.luckChance && rng() * 100 < oh.luckChance) f.buffs.luck += (oh.luck || 1);
                            if (oh.empowerChance && rng() * 100 < oh.empowerChance) f.buffs.empower += 1;
                        }
                        if (u.itemId === "pestle" && u.stars > 0) applyHeal(f, u.stars, st, ev);
                        if (u.adjPoisonChance > 0 && rng() < u.adjPoisonChance) foe.debuffs.poison += 1;
                    } else {
                        ev.push({ kind: "miss", toEnemy: foe.isEnemy });
                    }
                }

                // 방어/회복/버프 발동 처리
                if (def.block) {
                    let bAmt = def.block;
                    if (u.itemId === "buckler") bAmt += u.stars * 4;
                    if (u.itemId === "chainmail") { bAmt += u.stars * 5; f.buffs.thorns += u.stars; }
                    if (u.itemId === "garlic") bAmt += u.stars;
                    if (u.itemId === "rusty_shield" || u.itemId === "amber_gem") bAmt += u.stars * 2;
                    applyBlock(f, bAmt, st);
                    ev.push({ kind: "block", toEnemy: f.isEnemy });
                }
                if (def.stamDrainEnemy) foe.stam = Math.max(0, foe.stam - def.stamDrainEnemy);
                if (def.heal) {
                    let hAmt = def.heal + (u.inPotionBelt && def.tags.includes("alchemy") ? 4 : 0);
                    if (u.itemId === "cauldron" || u.itemId === "honey_jar" || u.itemId === "crystal_vial") hAmt += u.stars;
                    applyHeal(f, hAmt, st, ev);
                }
                if ((u.itemId === "garlic" || u.itemId === "oak_staff") && u.stars > 0) applyHeal(f, u.stars, st, ev);
                if (def.stamGain) f.stam = Math.min(f.maxStam, f.stam + def.stamGain + (u.itemId === "iron_boots" ? u.stars * 0.2 : 0));
                if (def.inflictPoison) {
                    foe.debuffs.poison += def.inflictPoison + (u.itemId === "cauldron" ? u.stars : 0);
                    ev.push({ kind: "poison_cast", toEnemy: foe.isEnemy });
                }
                if (def.inflictChill) {
                    foe.debuffs.chill = (foe.debuffs.chill || 0) + def.inflictChill;
                    ev.push({ kind: "chill_cast", toEnemy: foe.isEnemy });
                }
                if (def.thornsGain) f.buffs.thorns += def.thornsGain;
                if (def.luckGain) f.buffs.luck += def.luckGain;
                if (def.empowerGain) f.buffs.empower += def.empowerGain;
                if (def.empowerIfLuck5 && f.buffs.luck >= 5) f.buffs.empower += def.empowerIfLuck5;
                if (def.heatGain) f.buffs.heat += def.heatGain;
                if (def.manaGain) f.buffs.mana += def.manaGain;
                if (def.burnEnemyByHeat && f.buffs.heat > 0) {
                    dealDamage(f, foe, Math.max(2, f.buffs.heat * def.burnEnemyByHeat), st, false, ev);
                }
                if (def.slamByBlockPct && f.block > 0) {
                    dealDamage(f, foe, Math.max(2, f.block * (def.slamByBlockPct / 100)), st, false, ev);
                }
                if (def.cleanse) {
                    f.debuffs.poison = Math.max(0, f.debuffs.poison - def.cleanse);
                    f.debuffs.chill = Math.max(0, (f.debuffs.chill || 0) - def.cleanse);
                }
                if (def.manaBurstAt10 && f.buffs.mana >= 10) {
                    f.buffs.mana -= 10;
                    f.buffs.empower += 2; f.buffs.heat += 3; f.buffs.luck += 2;
                    ev.push({ kind: "tactic", toEnemy: f.isEnemy, text: "마나 과충전 폭발!" });
                }
            }
        }

        // 적 AI 전술 개입 (체력 55% 이하 시 자동 발동)
        if (P.hp > 0 && E.hp > 0 && !E.tacticUsed && E.hp <= E.maxHp * 0.55 && battle.time > 3.5) {
            useTactic(E, P, ev);
        }
        // 친구 대전에서는 전술도 양쪽 모두 자동 (직접 누르면 두 화면의 결과가 달라짐)
        if (battle.duel && P.hp > 0 && E.hp > 0 && !P.tacticUsed && P.hp <= P.maxHp * 0.55 && battle.time > 3.5) useTactic(P, E, ev);

        // 피로도(Fatigue): 18초 이후 1초마다 양측 고정 체력 감소 (무한 방어 루프 방지)
        if (battle.time >= 18 && P.hp > 0 && E.hp > 0) {
            const tickN = Math.floor(battle.time - 18) + 1;
            if (tickN > (battle.fatigueTick || 0)) {
                battle.fatigueTick = tickN;
                const fd = 2 + Math.floor(tickN * 1.4);
                const prevP = P.hp, prevE = E.hp;
                P.hp = Math.max(0, P.hp - fd);
                E.hp = Math.max(0, E.hp - fd);
                battle.fatigueTieLead = prevP !== prevE ? prevP > prevE : P.block >= E.block;
                ev.push({ kind: "fatigue", dmg: fd });
                tryRevive(P, ev);
                tryRevive(E, ev);
            }
        }

        if (P.hp <= 0 || E.hp <= 0) {
            battle.done = true;
            battle.win = P.hp !== E.hp ? P.hp > E.hp : (battle.fatigueTieLead != null ? battle.fatigueTieLead : P.block >= E.block);
            if (battle.flip) battle.win = !battle.win;
        }
    }

    // ----------------------------------------------------------------
    // 6. 적 아키타입 & 비동기 고스트 생성기
    // ----------------------------------------------------------------
    // 적 NPC 아키타입 (고유 이름 + 전투 시작/치명타/위기/승패 대사)
    const ENEMY_ARCHETYPES = [
        {
            name: "가시숲 순찰자 리아", classId: "ranger",
            bags: [["bag_ranger", 2, 1, 0], ["bag_leather", 4, 1, 0], ["bag_stamina", 2, 4, 0]],
            pool: ["shortbow", "wooden_sword", "acorn_collar", "banana", "spiked_collar", "emerald_bow", "dagger", "clover_charm", "thorn_whip"],
            lines: {
                start: ["바람이 내 편이야!", "화살은 빗나가지 않아."],
                crit: ["정확히 꿰뚫었어!", "이것이 숲의 눈이야!"],
                low: ["아직 물러설 수 없어!", "조금만 더 버티면…!"],
                win: ["숲의 규칙을 잊지 마."],
                lose: ["제법 날카로운 배낭이네…"],
            },
        },
        {
            name: "심연의 약초사 베라", classId: "alchemist",
            bags: [["bag_alchemist", 2, 1, 0], ["bag_leather", 4, 1, 0], ["bag_leather", 4, 3, 0]],
            pool: ["pestle", "herb_pouch", "poison_flask", "dagger", "poison_dagger", "health_potion", "greater_elixir", "cauldron", "garlic"],
            lines: {
                start: ["새 독약을 시험해 볼까?", "향긋한 약초 냄새지?"],
                crit: ["혈관에 잘 스며드네!", "처방전대로 아플 거야."],
                low: ["어머, 비상약을 마셔야겠네."],
                win: ["실험은 대성공이야~"],
                lose: ["다음엔 더 독하게 끓여야지…"],
            },
        },
        {
            name: "잿불 마도사 카일", classId: "pyro",
            bags: [["bag_pyro", 2, 1, 0], ["bag_mana", 4, 1, 0], ["bag_leather", 4, 3, 0]],
            pool: ["fire_wand", "coal", "mana_orb", "buckler", "sun_shield", "flame_tome", "archmage_staff", "inferno_blade", "phoenix_feather"],
            lines: {
                start: ["재가 될 준비는 됐나?", "화로가 달아오르기 시작했어!"],
                crit: ["타올라라, 불꽃이여!", "열기는 배신하지 않지!"],
                low: ["크윽, 불씨가 꺼지기 전에!"],
                win: ["역시 화력이 최고야!"],
                lose: ["내 마법봉이 식다니…"],
            },
        },
        {
            name: "강철 성채병 볼드", classId: "berserker",
            bags: [["bag_berserker", 2, 1, 0], ["bag_leather", 4, 1, 0], ["bag_leather", 2, 4, 0], ["bag_stamina", 4, 3, 0]],
            pool: ["warhammer", "whetstone", "buckler", "leather_cap", "titan_maul", "battle_axe", "chainmail", "horn_of_fury", "glacier_armor"],
            lines: {
                start: ["내 방패를 뚫어 봐라!", "정면 승부다!"],
                crit: ["강철의 맛을 봐라!", "부서져라!"],
                low: ["이제부터가 진짜 광전사다!"],
                win: ["하하! 성채는 무너지지 않는다!"],
                lose: ["훌륭한 일격이었다…"],
            },
        },
    ];
    const SHOP_NPCS = [
        {
            id: "luna", name: "달빛 상인 루나", col: "#b88cff", hood: "#7c52a8", hair: "#dfd0ff",
            idle: ["어서 와요~ 별빛이 좋은 밤이네요.", "별(★) 시너지를 잘 맞춰 보세요.", "조합 재료를 붙여 두면 다음 라운드에 합체돼요."],
            reroll: ["달빛 아래 새 물건을 꺼내 왔어요.", "이번 진열은 마음에 드시나요?"],
            sell: (g) => `귀한 물건이네요. ${g}G 드릴게요~`,
        },
        {
            id: "rena", name: "불꽃 대장장이 레나", col: "#ff8c5e", hood: "#b83b2a", hair: "#ff7242",
            idle: ["어이! 무기는 역시 묵직해야 제맛이지!", "강철은 두드릴수록 강해진다구!", "필요 없는 건 모루에 넣고 다시 쳐 봐!"],
            reroll: ["화덕에서 갓 꺼낸 신상이다!", "이번엔 대박 무기가 떴을걸?"],
            sell: (g) => `좋아! ${g}G에 사 두지!`,
        },
        {
            id: "seril", name: "황금 회계사 세릴", col: "#ffd66b", hood: "#a87e20", hair: "#ffe89e",
            idle: ["흥, 돈만 있다면 최고급도 보여 줄 수 있죠.", "할인 천장을 노리는 것도 실력이랍니다?", "거래는 냉정하게, 시너지는 화려하게."],
            reroll: ["수수료는 받았으니 특별히 바꿔 드릴게요.", "이번엔 투자 가치가 꽤 보이네요."],
            sell: (g) => `어머, 싼값에 넘기시네요? ${g}G예요.`,
        },
        {
            id: "mina", name: "새벽 약초사 미나", col: "#7fe39b", hood: "#2e7d52", hair: "#a8f5be",
            idle: ["저… 필요한 약초가 있으면 말씀해 주세요…!", "다치지 않게 회복 물약도 꼭 챙기세요.", "조합 성공하시면 저도 기뻐요… 헤헤."],
            reroll: ["새로 딴 약초랑 물약들을 가져왔어요!", "행운이 함께하길 바랄게요…!"],
            sell: (g) => `아, 감사합니다…! ${g}G 여기 있어요.`,
        },
    ];
    let shopNpcIdx = 0;
    let shopNpcLine = SHOP_NPCS[0].idle[0];
    let shopNpcTimer = 0;

    // 40명의 적 NPC 로스터 (수인 14명 · 인간형 몬스터 14명 · 타 종족 12명)
    const ENEMY_ROSTER = [
        // 수인 (14명)
        ["늑대인간 펜리스", "수인", "berserker", "#8c9bb8"],
        ["여우 궁수 코하쿠", "수인", "ranger", "#ff9d5e"],
        ["검은 고양이 섀도", "수인", "alchemist", "#a278d8"],
        ["호랑이 무사 백호", "수인", "berserker", "#ff844d"],
        ["토끼 연금술사 루비", "수인", "alchemist", "#ff9ec4"],
        ["매 날개 사냥꾼 아퀼", "수인", "ranger", "#7cb8ff"],
        ["곰 대장장이 우르스", "수인", "berserker", "#b8825a"],
        ["하이에나 도적 카르", "수인", "ranger", "#c7a36b"],
        ["백사 주술사 세이라", "수인", "alchemist", "#7ef0b8"],
        ["사자 기사 레오나르", "수인", "berserker", "#ffd66b"],
        ["까마귀 점술가 녹스", "수인", "pyro", "#7c6ea8"],
        ["수달 포션상 토토", "수인", "alchemist", "#6ed4d4"],
        ["붉은 여우 마도사 미코", "수인", "pyro", "#ff6b6b"],
        ["사슴 수호자 에릴", "수인", "ranger", "#98e878"],
        // 인간형 몬스터 (14명)
        ["고블린 상인 그릭", "몬스터", "ranger", "#7ec45a"],
        ["오크 광전사 그롬", "몬스터", "berserker", "#6aa84f"],
        ["스켈레톤 검사 렉스", "몬스터", "berserker", "#d8d4e8"],
        ["리치 학자 모르그", "몬스터", "pyro", "#9c6eff"],
        ["뱀파이어 백작 카밀", "몬스터", "alchemist", "#d94f6e"],
        ["임프 불장난꾼 피피", "몬스터", "pyro", "#ff6b42"],
        ["서큐버스 비올렛", "몬스터", "pyro", "#c46eff"],
        ["트롤 분쇄자 바르그", "몬스터", "berserker", "#5c8c62"],
        ["리자드맨 창병 크록", "몬스터", "ranger", "#52b88a"],
        ["하피 질풍수 세나", "몬스터", "ranger", "#7fe3f0"],
        ["코볼트 광부 티키", "몬스터", "pyro", "#d99b52"],
        ["미노타우로스 타우르", "몬스터", "berserker", "#a85a4a"],
        ["다크 슬라임 젤리아", "몬스터", "alchemist", "#7a5ce0"],
        ["듀라한 기사 헤르만", "몬스터", "berserker", "#68728c"],
        // 타 인간형 종족 (12명)
        ["하이엘프 명궁 셀레네", "엘프", "ranger", "#a8f5c8"],
        ["다크엘프 독살자 실비아", "엘프", "alchemist", "#b07cff"],
        ["드워프 룬장인 발린", "드워프", "berserker", "#e0a95e"],
        ["마그마 드워프 토린", "드워프", "pyro", "#ff7a47"],
        ["천족 성기사 아우렐", "천족", "berserker", "#fff0a6"],
        ["천족 치유사 세라핌", "천족", "alchemist", "#d4f2ff"],
        ["마족 화염군주 아스모", "마족", "pyro", "#ff4d6d"],
        ["마족 흑마도사 리리스", "마족", "pyro", "#c55aff"],
        ["용인족 화룡사 이그니", "용인", "pyro", "#ff8838"],
        ["용인족 빙룡기사 프레이", "용인", "berserker", "#6ec6ff"],
        ["요정 정령사 플로라", "요정", "ranger", "#98ff98"],
        ["오토마톤 제로-9", "기계족", "ranger", "#9aaec7"],
    ].map(([name, race, classId, col]) => ({
        name: `[${race}] ${name}`,
        race, classId, col,
        lines: {
            start: race === "수인" ? ["냄새로 다 알고 있어!", "야생의 본능을 보여 주지!"]
                : race === "몬스터" ? ["크르르… 좋은 배낭이군!", "어둠의 맛을 보거라!"]
                : ["우리 종족의 비술을 시험해 봐!", "각오하고 덤벼라!"],
            crit: ["결정타다!", "제법 아플 걸!", "빈틈이 훤히 보였어!"],
            low: ["아직 쓰러질 수 없어!", "조금만 더… 버텨라!"],
            win: ["역시 내 빌드가 한 수 위야!", "승리의 트로피는 내 것!"],
            lose: ["크윽… 다음엔 지지 않아…", "대단한 배낭 조합이네…"],
        },
    }));
    const SHOP_NPC_LINES = SHOP_NPCS[0].idle;

    // 시드 기반 난수기 (오늘의 도전 모드 & 재현성 지원)
    function makeSeededRng(seedNum) {
        let a = (seedNum >>> 0) || 1;
        return () => {
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    // ---------------- 온라인 순위 (Firebase Firestore REST · 규칙은 Backpack/firestore.rules) ----------------
    // 전체: rank/{자동}, 오늘의 도전: day/{날짜}/s/{자동} — 칸: n 닉네임, s 점수, c 직업, w 승, r 라운드, l 목숨
    const RANK_URL = "https://firestore.googleapis.com/v1/projects/backpack-4bdb9/databases/(default)/documents";
    const NICK_KEY = "game.backpack.nick";
    const BAD_NICK = /시발|씨발|병신|개새|좆|섹스|fuck|shit/i;
    const Rank = {
        cache: {}, // 경로별 { st: "load" | "ok" | "fail", list, at }
        path: (day) => (day ? `day/${day}/s` : "rank"),
        async req(url, body) {
            const ac = new AbortController(), t = setTimeout(() => ac.abort(), 7000);
            try {
                const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ac.signal });
                if (!r.ok) throw new Error("HTTP " + r.status);
                return await r.json();
            } finally { clearTimeout(t); }
        },
        load(day, force) {
            const k = Rank.path(day), old = Rank.cache[k];
            if (old && !force && (old.st === "load" || Date.now() - old.at < 60000)) return old; // 1분 동안은 다시 묻지 않음
            const c = (Rank.cache[k] = { st: "load", list: old ? old.list : [], at: Date.now() });
            const parent = day ? `/day/${day}` : "";
            Rank.req(`${RANK_URL}${parent}:runQuery`, { structuredQuery: { from: [{ collectionId: day ? "s" : "rank" }], orderBy: [{ field: { fieldPath: "s" }, direction: "DESCENDING" }], limit: 20 } })
                .then((rows) => {
                    const best = {};
                    for (const d of rows) {
                        const f = d.document && d.document.fields;
                        if (!f || !f.n || !f.s) continue;
                        const e = { n: String(f.n.stringValue || "").slice(0, 12), s: Number(f.s.integerValue) || 0, c: f.c ? f.c.stringValue : "", w: f.w ? Number(f.w.integerValue) : 0 };
                        if (!best[e.n] || best[e.n].s < e.s) best[e.n] = e; // 닉네임마다 가장 높은 기록만
                    }
                    c.list = Object.values(best).sort((a, b) => b.s - a.s).slice(0, 10);
                    c.st = "ok";
                }).catch(() => { c.st = "fail"; });
            return c;
        },
        async send(day, e) {
            const int = (v) => ({ integerValue: String(v) });
            await Rank.req(`${RANK_URL}/${Rank.path(day)}`, { fields: { n: { stringValue: e.n }, s: int(e.s), c: { stringValue: e.c }, w: int(e.w), r: int(e.r), l: int(e.l) } });
        },
    };

    // ---------------- 사람과 겨루기: 배낭 글자화 · 검사 · 온라인 결투(다른 사람의 배낭) ----------------
    const DUEL_VER = 2; // 아이템 수치나 전투 계산을 바꾸면 1 올릴 것 (버전이 다르면 친구 대전 불가)
    const DUEL_WINS = 5;
    const cleanNick = (v) => String(v || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 12);
    const showNick = (v) => { const n = cleanNick(v); return n && !BAD_NICK.test(n) ? n : "이름 없는 모험가"; };
    const packList = (a) => JSON.stringify(a.map((o) => [o.itemId, o.x, o.y, o.rot | 0]));
    // 받은 배낭은 그대로 믿지 않고, 실제 게임에서 놓을 수 있는 배치인지 다시 확인
    function unpackBuild(classId, bagStr, itemStr, minItems = 1) {
        try {
            if (!CLASSES.some((c) => c.id === classId)) return null;
            const read = (str, wantBag, from) => {
                const a = JSON.parse(str);
                if (!Array.isArray(a) || a.length > 63) return null;
                const out = [];
                for (const [id, x, y, rot] of a) {
                    if (!Object.prototype.hasOwnProperty.call(ITEMS, id) || !!ITEMS[id].isBag !== wantBag) return null;
                    if (![x, y, rot].every(Number.isInteger) || rot < 0 || rot > 3) return null;
                    out.push({ uid: from++, itemId: id, x, y, rot, inGrid: true });
                }
                return out;
            };
            const bags = read(bagStr, true, 9000), items = read(itemStr, false, 9100);
            if (!bags || !items || !bags.length || items.length < minItems) return null;
            const used = new Set(), bagCells = new Set();
            for (const [list, mine] of [[bags, bagCells], [items, used]]) for (const o of list) for (const [dx, dy] of getRotShape(o.itemId, o.rot).cells) {
                const x = o.x + dx, y = o.y + dy, k = x + "," + y;
                if (x < 0 || y < 0 || x >= GW || y >= GH || mine.has(k) || (mine === used && !bagCells.has(k))) return null;
                mine.add(k);
            }
            return { classId, bags, items };
        } catch { return null; }
    }
    const DEV_KEY = "game.backpack.dev"; // 내 배낭이 나에게 나오지 않게 구별하는 무작위 번호
    const newToken = () => Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("");
    const deviceId = () => { try { let v = localStorage.getItem(DEV_KEY); if (!v) localStorage.setItem(DEV_KEY, (v = newToken())); return v; } catch { return "nostorage000"; } };
    const PVP_LINES = { start: ["잘 부탁해!", "내 배낭을 보여 주지!"], crit: ["제대로 들어갔다!", "좋았어!"], low: ["아직 끝나지 않았어!"], win: ["좋은 승부였어!"], lose: ["다음엔 지지 않아!"] };
    const fsStr = (v) => ({ stringValue: v }), fsInt = (v) => ({ integerValue: String(v) });
    const fsGet = (f, k) => (f && f[k] ? (f[k].stringValue !== undefined ? f[k].stringValue : Number(f[k].integerValue)) : undefined);
    const Ghost = {
        ready: {}, // 라운드 → 받아 둔 상대
        async find(round, wins) {
            if (Ghost.ready[round] !== undefined) return;
            Ghost.ready[round] = null;
            // 문서 이름이 무작위이므로, 무작위 이름부터 뒤로 읽으면 무작위 상대가 됨
            const root = RANK_URL.slice(RANK_URL.indexOf("/v1/") + 4), abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
            const rnd = Array.from({ length: 20 }, () => abc[Math.floor(Math.random() * 62)]).join("");
            const q = (from) => Rank.req(`${RANK_URL}/gh/${round}:runQuery`, { structuredQuery: { from: [{ collectionId: "s" }], orderBy: [{ field: { fieldPath: "__name__" }, direction: "ASCENDING" }], ...(from ? { startAt: { values: [{ referenceValue: `${root}/gh/${round}/s/${from}` }], before: true } } : {}), limit: 10 } });
            const read = (rows) => rows.map((d) => {
                const f = d.document && d.document.fields;
                if (!f || fsGet(f, "u") === deviceId()) return null;
                const b = unpackBuild(fsGet(f, "c"), fsGet(f, "b"), fsGet(f, "i"));
                return b && { ...b, name: showNick(fsGet(f, "n")), wins: fsGet(f, "w") || 0 };
            }).filter(Boolean);
            try {
                let list = read(await q(rnd));
                if (list.length < 3) list = list.concat(read(await q("")));
                list.sort((a, b) => Math.abs(a.wins - wins) - Math.abs(b.wins - wins)); // 승수가 비슷한 상대 우선
                if (list.length) Ghost.ready[round] = list[Math.floor(Math.random() * Math.min(3, list.length))];
            } catch { delete Ghost.ready[round]; }
        },
        send(S, nick) {
            const placed = S.items.filter((x) => x.inGrid);
            Rank.req(`${RANK_URL}/gh/${S.round}/s`, { fields: { n: fsStr(nick), c: fsStr(S.classId), w: fsInt(S.wins), u: fsStr(deviceId()), b: fsStr(packList(S.bags)), i: fsStr(packList(placed)) } }).catch(() => {});
        },
    };
    // 친구 대전 방: 문서는 모두 "새로 만들기"만 하고 고치지 않음 → 서로의 기록을 바꿀 수 없음
    const Room = {
        async get(path) {
            const ac = new AbortController(), t = setTimeout(() => ac.abort(), 7000);
            try {
                const r = await fetch(`${RANK_URL}/room/${path}`, { signal: ac.signal, cache: "no-store" });
                if (r.status === 404) return null;
                if (!r.ok) throw new Error("HTTP " + r.status);
                return (await r.json()).fields || {};
            } finally { clearTimeout(t); }
        },
        // 이미 있으면 false. 응답을 못 받았을 때는 실제로 써졌는지 다시 읽어 확인
        async put(dir, id, fields, tries = 4) {
            const url = `${RANK_URL}/${dir}?documentId=${id}`, at = dir === "room" ? id : `${dir.slice(5)}/${id}`;
            for (let n = 0; ; n++) {
                try { await Rank.req(url, { fields }); return true; } catch (e) {
                    const cur = await Room.get(at).catch(() => undefined);
                    if (cur) return Object.keys(fields).every((k) => fsGet(cur, k) === fsGet(fields, k));
                    if (n >= tries - 1 || /403/.test(e.message)) throw e;
                    await new Promise((r) => setTimeout(r, 1200));
                }
            }
        },
    };

    function todaySeedInfo() {
        const d = new Date();
        const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        let h = 2166136261;
        for (let i = 0; i < label.length; i++) { h ^= label.charCodeAt(i); h = Math.imul(h, 16777619); }
        return { label, seed: h >>> 0 };
    }
    function unlockCodex(ids) {
        try {
            const cur = getCodexMap();
            let changed = false;
            for (const id of ids) { if (id && ITEMS[id] && !cur[id]) { cur[id] = 1; changed = true; } }
            if (changed) localStorage.setItem(CODEX_KEY, JSON.stringify(cur));
            return cur;
        } catch { return {}; }
    }
    function getCodexMap() {
        try { const c = JSON.parse(localStorage.getItem(CODEX_KEY)); return c && typeof c === "object" && !Array.isArray(c) ? c : {}; } catch { return {}; } // 저장값이 깨졌으면 빈 도감
    }
    function recordHallOfFame(entry) {
        try {
            const list = getHallOfFame();
            list.unshift(entry);
            while (list.length > 12) list.pop();
            localStorage.setItem(HOF_KEY, JSON.stringify(list));
        } catch { /* 무시 */ }
    }
    function getHallOfFame() {
        try { const h = JSON.parse(localStorage.getItem(HOF_KEY)); return Array.isArray(h) ? h.filter((x) => x && typeof x === "object") : []; } catch { return []; } // 저장값이 깨졌으면 빈 목록
    }

    function generateEnemyBuild(round, rng, noGhost) {
        // 저장된 플레이어 고스트가 해당 라운드에 있으면 35% 확률로 매칭
        try {
            const ghosts = JSON.parse(localStorage.getItem(GHOST_KEY) || "[]");
            const same = noGhost ? [] : ghosts.filter((g) => g.round === round); // 오늘의 도전은 기록 대전 제외(고정 대진)
            if (same.length && rng() < 0.35) {
                const pick = same[Math.floor(rng() * same.length)];
                return { name: pick.name + " (고스트)", artKey: "hero_" + pick.classId, classId: pick.classId, bags: pick.bags, items: pick.items };
            }
        } catch { /* 무시 */ }

        const useRoster = rng() < 0.72;
        const rosterPick = useRoster ? ENEMY_ROSTER[Math.floor(rng() * ENEMY_ROSTER.length)] : null;
        const arch = rosterPick
            ? (ENEMY_ARCHETYPES.find((a) => a.classId === rosterPick.classId) || ENEMY_ARCHETYPES[0])
            : ENEMY_ARCHETYPES[Math.floor(rng() * ENEMY_ARCHETYPES.length)];
        const bagCount = round <= 2 ? 1 : round <= 5 ? 2 : arch.bags.length;
        let uid = 9000;
        const bags = arch.bags.slice(0, bagCount).map(([id, x, y, rot]) => ({ uid: uid++, itemId: id, x, y, rot, inGrid: true }));
        const budget = 8 + round * 6;
        let spent = 0;
        const items = [];
        const maxTierIdx = round <= 2 ? 3 : round <= 4 ? 5 : round <= 7 ? 7 : arch.pool.length;
        const cands = arch.pool.slice(0, maxTierIdx);

        for (let tries = 0; tries < 75 && spent < budget; tries++) {
            const arms = items.length ? cands : cands.filter((k) => ITEMS[k].dmg); // 첫 장비는 무기
            const id = arms[Math.floor(rng() * arms.length)];
            const def = ITEMS[id];
            if (!def || spent + def.cost > budget + 2) continue;
            const rot = Math.floor(rng() * 4);
            let placed = false;
            for (let y = 0; y < GH && !placed; y++) {
                for (let x = 0; x < GW && !placed; x++) {
                    const chk = checkPlacement(id, rot, x, y, bags, items, -1);
                    if (chk.ok && !chk.swapItem) {
                        items.push({ uid: uid++, itemId: id, x, y, rot, inGrid: true });
                        spent += def.cost;
                        placed = true;
                    }
                }
            }
        }
        return {
            name: rosterPick ? `${rosterPick.name} (R${round})` : `${arch.name} (R${round})`,
            classId: arch.classId,
            artKey: rosterPick ? "foe_" + ENEMY_ROSTER.indexOf(rosterPick) : "arch_" + ENEMY_ARCHETYPES.indexOf(arch),
            npcLines: rosterPick ? rosterPick.lines : arch.lines,
            bags, items,
        };
    }

    function recordGhost(round, classId, bags, items) {
        try {
            const cls = CLASSES.find((c) => c.id === classId);
            const list = JSON.parse(localStorage.getItem(GHOST_KEY) || "[]");
            list.push({
                round, classId,
                name: (cls ? cls.name : "모험가") + " 기록",
                bags: bags.map((b) => ({ ...b })),
                items: items.filter((it) => it.inGrid).map((it) => ({ ...it })),
            });
            while (list.length > 36) list.shift();
            localStorage.setItem(GHOST_KEY, JSON.stringify(list));
        } catch { /* 무시 */ }
    }

    // ----------------------------------------------------------------
    // 7. 상점 생성기 (희망 태그 보장 + 3회 리롤 확정 할인 + 모루 제련)
    // ----------------------------------------------------------------
    function rollShopSlot(round, forceTag, forceBag, forceSale, rng) {
        const pool = Object.values(ITEMS).filter((it) => {
            if (it.shopHidden) return false;
            if (forceBag && !it.isBag) return false;
            if (!forceBag && it.isBag && rng() > 0.18) return false;
            if (forceTag && !it.tags.includes(forceTag)) return false;
            if (round <= 2 && (it.rarity === "epic" || it.rarity === "legendary")) return false;
            if (round <= 1 && it.rarity === "rare") return false;
            return true;
        });
        const list = pool.length ? pool : Object.values(ITEMS).filter((it) => !it.shopHidden);
        // 라운드에 따른 등급 가중치 보정
        const weights = list.map((it) => {
            let w = RARITY[it.rarity].w;
            if (it.rarity === "rare") w += round * 2.2;
            if (it.rarity === "epic") w += Math.max(0, round - 2) * 1.8;
            return w;
        });
        let sum = weights.reduce((a, b) => a + b, 0), r = rng() * sum, pick = list[0];
        for (let i = 0; i < list.length; i++) {
            r -= weights[i];
            if (r <= 0) { pick = list[i]; break; }
        }
        const sale = forceSale || rng() < 0.14;
        const price = sale ? Math.max(1, Math.ceil(pick.cost * 0.5)) : pick.cost;
        return { itemId: pick.id, price, sale, locked: false, sold: false };
    }

    function refreshShop(state, isFree) {
        if (!isFree) {
            const cost = state.rerollsThisRound < 2 ? 1 : 2;
            if (state.gold < cost) { BpAudio.sfx("error"); return false; }
            state.gold -= cost;
            state.rerollsThisRound++;
            state.pityCounter++;
            BpAudio.sfx("reroll");
        }
        const rng = state.dailySeed || state.duelSeed ? makeSeededRng((state.dailySeed || state.duelSeed) + state.round * 997 + state.rerollsThisRound * 131) : Math.random;
        const guaranteeSale = state.pityCounter >= 3;
        if (guaranteeSale) state.pityCounter = 0;

        let tagPlaced = !state.focusTag;
        let bagPlaced = state.shop.some((s) => s && !s.sold && s.locked && ITEMS[s.itemId].isBag);
        for (let i = 0; i < 5; i++) {
            const cur = state.shop[i];
            if (cur && !cur.sold && cur.locked) continue;
            const wantBag = !bagPlaced && i === 0 && rng() < 0.72;
            const wantTag = !tagPlaced && (i === 1 || i === 4);
            const slot = rollShopSlot(state.round, wantTag ? state.focusTag : null, wantBag, guaranteeSale && i === 2, rng);
            if (ITEMS[slot.itemId].isBag) bagPlaced = true;
            if (state.focusTag && ITEMS[slot.itemId].tags.includes(state.focusTag)) tagPlaced = true;
            state.shop[i] = slot;
        }
        return true;
    }

    // ----------------------------------------------------------------
    // 8. 메인 게임 인스턴스 (상태 · 입력 · UI 그리기)
    // ----------------------------------------------------------------
    function startGame(api) {
        const { c: canvas, ctx } = api.canvas(W, H);
        loadArt();
        canvas.width = W * 2; canvas.height = H * 2;
        ctx.setTransform(2, 0, 0, 2, 0, 0);
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
        canvas.style.imageRendering = "auto";
        // 픽셀 게임이 아니므로 정수 배율 대신 창에 맞춰 최대한 크게 보여 줌
        const box = canvas.parentElement;
        const fitBig = () => { if (!box || !box.clientWidth) return; const k = Math.max(0.25, Math.min((box.clientWidth - 16) / W, (box.clientHeight - 16) / H)); canvas.style.width = W * k + "px"; canvas.style.height = H * k + "px"; };
        const fitRo = typeof ResizeObserver !== "undefined" && box ? new ResizeObserver(fitBig) : null;
        if (fitRo) fitRo.observe(box);
        fitBig();
        let running = true, raf = 0, lastTs = 0;
        let mouse = { x: 0, y: 0, down: false };
        let drag = null; // { kind:"item"|"bag"|"shop", obj, shopIdx, rot, offX, offY, orig }
        let hoverItem = null; // 툴팁 대상 { itemId, inst, price, sale }
        let bagOnlyMode = false; // Tab: 가방 배치 모드
        let showVolModal = false;
        let uiT = 0; // 화면 움직임용 시간(초)
        const scoreOf = () => S.wins * 100 + S.round * 15 + S.lives * 20; // 보안 규칙의 공식과 같아야 함
        const rankDay = () => (S.dailySeed && /^\d{4}-\d{2}-\d{2}$/.test(S.dailyLabel) ? S.dailyLabel : "");
        let rankState = "idle", rankMsg = ""; // idle → sending → sent
        let nickEl = null;
        const RANK_BOX = { x: 750, y: 108, w: 200, h: 416 };
        const RANK_BTN = { x: 768, y: 476, w: 164, h: 34 };
        // 닉네임 칸: 캔버스 위에 진짜 입력 칸을 겹쳐 놓음 (한글 입력 때문)
        function syncNick() {
            const show = S.phase === "gameover" && !D && rankState !== "sent" && !showCodexModal && !showVolModal;
            if (!show) { if (nickEl) { nickEl.remove(); nickEl = null; } return; }
            if (!nickEl) {
                nickEl = document.createElement("input");
                nickEl.maxLength = 12; nickEl.placeholder = "닉네임 (12자까지)"; nickEl.spellcheck = false;
                try { nickEl.value = localStorage.getItem(NICK_KEY) || ""; } catch { /* 무시 */ }
                nickEl.style.cssText = "position:fixed;z-index:9999;box-sizing:border-box;border:2px solid #8a5a20;border-radius:5px;background:#f3e2b8;color:#2a1a10;text-align:center;font-family:BpBatang,'Malgun Gothic',serif;font-weight:bold;outline:none;padding:0 4px";
                for (const ev of ["keydown", "keyup", "keypress"]) nickEl.addEventListener(ev, (e) => {
                    e.stopPropagation();
                    if (ev === "keydown" && e.key === "Enter" && !e.isComposing) submitRank();
                });
                (canvas.parentElement || document.body).appendChild(nickEl);
            }
            const b = canvas.getBoundingClientRect(), k = b.width / W, css = { left: b.left + 768 * k, top: b.top + 442 * k, width: 164 * k, height: 28 * k };
            for (const q in css) { const v = css[q].toFixed(1) + "px"; if (nickEl.style[q] !== v) nickEl.style[q] = v; }
            nickEl.style.fontSize = (12.5 * k).toFixed(1) + "px";
        }
        async function submitRank() {
            if (rankState !== "idle" || !nickEl) return;
            const n = nickEl.value.replace(/\s+/g, " ").trim().slice(0, 12);
            if (!n) { rankMsg = "닉네임을 적어 주세요"; BpAudio.sfx("error"); nickEl.focus(); return; }
            if (BAD_NICK.test(n)) { rankMsg = "쓸 수 없는 닉네임입니다"; BpAudio.sfx("error"); return; }
            try { localStorage.setItem(NICK_KEY, n); } catch { /* 무시 */ }
            const day = rankDay(), run = S, e = { n, s: scoreOf(), c: S.classId, w: S.wins, r: S.round, l: S.lives };
            rankState = "sending"; rankMsg = "올리는 중…";
            try {
                await Rank.send("", e);
                if (day) await Rank.send(day, e).catch(() => {}); // 전체 순위에 올라갔으면 성공으로 봄 (다시 눌러 겹치지 않게)
                if (S === run) { rankState = "sent"; rankMsg = "순위에 올렸습니다!"; BpAudio.sfx("sparkle"); }
                Rank.load("", true); if (day) Rank.load(day, true);
            } catch {
                if (S === run) { rankState = "idle"; rankMsg = "못 올렸습니다. 인터넷 확인"; BpAudio.sfx("error"); }
            }
        }
        function drawRankRows(data, x, y, w, rowH, mine) {
            if (data.st === "fail") { fit("순위를 불러오지 못했습니다", x + w / 2, y + 30, "#ffb0a0", 11.5, "center", true, w); fit("(인터넷 연결 확인)", x + w / 2, y + 50, "#d8c8a8", 10.5, "center", false, w); return; }
            if (!data.list.length) { fit(data.st === "load" ? "불러오는 중…" : "첫 기록의 주인공이 되어 보세요!", x + w / 2, y + 36, "#e8d8b0", 11.5, "center", true, w); return; }
            data.list.forEach((e, i) => {
                const ry = y + i * rowH, me = mine && e.n === mine;
                rrect(x, ry, w, rowH - 3, 3, me ? "#7a5418d0" : "#140d0ac0", i < 3 ? ["#ffd66b", "#d8dce8", "#d89a5a"][i] : "#5a4028", 1);
                const ty = ry + (rowH - 3) / 2 - 7, cc = CLASSES.find((c) => c.id === e.c);
                txt(String(i + 1), x + 12, ty, ["#ffd66b", "#e8ecf4", "#f0b070"][i] || "#d8c8a8", 11, "center", true);
                if (cc && ready("hero_" + e.c)) { const im = IMG["hero_" + e.c], n = im.naturalWidth, q = rowH - 5; ctx.drawImage(im, n * 0.2, n * 0.08, n * 0.56, n * 0.56, x + 22, ry + 1, q, q); }
                fit(e.n, x + 24 + rowH, ty, "#f4eefb", 11, "left", true, w - rowH - 74);
                txt(e.s.toLocaleString(), x + w - 6, ty, "#ffd66b", 11, "right", true);
            });
        }
        let showCodexModal = false, codexTab = 0; // 0: 조합식 사전, 1: 장비 도감, 2: 명예의 전당
        let mode = "solo"; // 직업 선택 화면의 모드: solo | daily | online | duel
        let D = null; // 친구 대전 상태
        const MODES = [["solo", "🎒 혼자 모험", "컴퓨터 상대와 10승에 도전"], ["daily", "📅 오늘의 도전", "모두 같은 상점과 상대로 겨루는 하루 한 판"], ["online", "👑 온라인 결투", "다른 사람이 만든 배낭과 싸워 10승에 도전"], ["duel", "⚔ 친구 대전", "방 번호로 만나 5승을 먼저 하면 승리"]];
        const modeRect = (i) => ({ x: W / 2 - 312 + i * 157, y: 111, w: 153, h: 31 });
        const myNick = () => { try { return cleanNick(localStorage.getItem(NICK_KEY)); } catch { return ""; } };
        let undoStack = [];
        let bannerText = "", bannerTimer = 0;
        let particles = [], floatTexts = [], projectiles = [];

        function flashBanner(txt, sec = 2.4) { bannerText = txt; bannerTimer = sec; }

        // 게임 상태
        let S = {
            phase: "select", // "select" | "shop" | "craft_anim" | "battle" | "result" | "gameover"
            classId: "ranger",
            round: 1,
            wins: 0,
            lives: 5,
            targetWins: 10,
            gold: 11,
            focusTag: null,
            rerollsThisRound: 0,
            pityCounter: 0,
            anvilUsed: false,
            relicChosen: false,
            dailySeed: 0,
            dailyLabel: "",
            hofRecorded: false,
            nextUid: 1,
            bags: [],
            items: [], // inGrid:true(격자 위) 또는 inGrid:false(하단 보관함 storageX, storageY)
            shop: [null, null, null, null, null],
            speedIdx: 0, // 0: 1x, 1: 2x, 2: 4x
        };
        let battle = null;

        function pushUndo() {
            const snap = JSON.stringify({
                gold: S.gold, focusTag: S.focusTag, anvilUsed: S.anvilUsed,
                nextUid: S.nextUid, bags: S.bags, items: S.items, shop: S.shop,
            });
            if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
            undoStack.push(snap);
            if (undoStack.length > 20) undoStack.shift();
        }
        function popUndo() {
            if (S.phase !== "shop" || drag || !undoStack.length) { BpAudio.sfx("error"); return; }
            const prev = JSON.parse(undoStack.pop());
            Object.assign(S, prev);
            BpAudio.sfx("undo");
            flashBanner("이전 배치 상태로 되돌렸습니다.", 1.4);
            saveRun();
        }

        function saveRun() {
            if (S.phase === "select" || S.phase === "gameover" || D) return; // 친구 대전은 저장하지 않음
            try {
                localStorage.setItem(SAVE_KEY, JSON.stringify({
                    v: 1, streak: S.streak || 0, classId: S.classId, round: S.round, wins: S.wins, lives: S.lives,
                    targetWins: S.targetWins, gold: S.gold, focusTag: S.focusTag,
                    rerollsThisRound: S.rerollsThisRound, pityCounter: S.pityCounter,
                    anvilUsed: S.anvilUsed, relicChosen: S.relicChosen,
                    dailySeed: S.dailySeed, dailyLabel: S.dailyLabel, online: !!S.online,
                    nextUid: S.nextUid, pending: S.pending || null,
                    bags: S.bags, items: S.items, shop: S.shop, speedIdx: S.speedIdx,
                }));
            } catch { /* 무시 */ }
        }
        function clearSave() {
            if (D) return;
            try { localStorage.removeItem(SAVE_KEY); } catch { /* 무시 */ }
        }
        function loadRun() {
            try {
                const d = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
                if (!d || d.v !== 1 || !Array.isArray(d.bags) || !d.bags.length) return false;
                const validClass = CLASSES.some((c) => c.id === d.classId) ? d.classId : CLASSES[0].id;
                const validBags = d.bags.filter((b) => b && ITEMS[b.itemId] && ITEMS[b.itemId].isBag);
                if (!validBags.length) return false;
                const validItems = Array.isArray(d.items) ? d.items.filter((it) => it && ITEMS[it.itemId]) : [];
                const validShop = Array.isArray(d.shop) && d.shop.length === 5
                    ? d.shop.map((s) => (s && ITEMS[s.itemId] ? s : null))
                    : [null, null, null, null, null];
                S.classId = validClass;
                S.streak = Math.max(0, Number(d.streak) || 0);
                S.round = Math.max(1, Math.min(50, Number(d.round) || 1));
                S.wins = Math.max(0, Math.min(15, Number(d.wins) || 0));
                S.lives = Math.max(1, Math.min(5, Number(d.lives) || 5));
                S.targetWins = d.targetWins === 15 ? 15 : 10;
                S.gold = Math.max(0, Math.min(999, Number(d.gold) || 0));
                S.focusTag = TAG_INFO[d.focusTag] ? d.focusTag : null;
                S.rerollsThisRound = Math.max(0, Number(d.rerollsThisRound) || 0);
                S.pityCounter = Math.max(0, Math.min(3, Number(d.pityCounter) || 0));
                S.anvilUsed = !!d.anvilUsed;
                S.relicChosen = !!d.relicChosen;
                S.dailySeed = Number(d.dailySeed) || 0;
                S.dailyLabel = typeof d.dailyLabel === "string" ? d.dailyLabel.slice(0, 16) : "";
                S.online = d.online === true && !!myNick();
                S.nextUid = Math.max(1, Number(d.nextUid) || 100);
                S.bags = validBags;
                S.items = validItems;
                for (const it of S.items) if (!it.inGrid && !(it.sx >= TRAY_X && it.sx <= TRAY_X + TRAY_W && it.sy >= TRAY_Y && it.sy <= 554)) assignStoragePos(it);
                S.shop = validShop;
                S.speedIdx = Math.max(0, Math.min(2, Number(d.speedIdx) || 0));
                S.phase = S.round >= 5 && !S.relicChosen ? "relic" : "shop";
                S.pending = d.pending && d.pending.foe && Array.isArray(d.pending.foe.bags) && Array.isArray(d.pending.foe.items) ? d.pending : null;
                S.duelSeed = 0; S.hofRecorded = false;
                undoStack = [];
                return true;
            } catch { /* 무시 */ }
            return false;
        }

        // 보관함 빈 자리 자동 배정
        function assignStoragePos(inst) {
            inst.inGrid = false;
            const tray = S.items.filter((x) => !x.inGrid && x.uid !== inst.uid);
            for (let i = 0; ; i++) { // 8칸 × 3줄, 다 차면 반 칸 비껴서 겹쳐 놓음
                const half = Math.floor(i / 24) % 2 ? 23 : 0;
                const sx = 58 + (i % 8) * 46 + half, sy = 460 + (Math.floor(i / 8) % 3) * 47;
                if (i >= 48 || !tray.some((x) => Math.abs(x.sx - sx) < 20 && Math.abs(x.sy - sy) < 20)) { inst.sx = sx; inst.sy = sy; return; }
            }
        }

        function initNewRun(classId) {
            const cls = CLASSES.find((x) => x.id === classId) || CLASSES[0];
            const td = todaySeedInfo();
            S = {
                phase: "shop", classId: cls.id, round: 1, wins: 0, lives: 5, targetWins: 10,
                gold: 11, focusTag: null, rerollsThisRound: 0, pityCounter: 0, anvilUsed: false,
                relicChosen: false,
                dailySeed: !D && mode === "daily" ? td.seed : 0,
                dailyLabel: !D && mode === "daily" ? td.label : "",
                online: !D && mode === "online", duelSeed: D ? D.seed + D.g * 104729 : 0,
                hofRecorded: false,
                nextUid: 1, bags: [], items: [], shop: [null, null, null, null, null], speedIdx: S.speedIdx || 0,
            };
            if (D) S.targetWins = DUEL_WINS; // 목숨 5개 = 상대가 5승 하면 끝
            Ghost.ready = {};
            if (S.online) Ghost.find(1, 0);
            undoStack = [];
            S.bags.push({ uid: S.nextUid++, itemId: cls.startBag, x: 2, y: 2, rot: 0, inGrid: true });
            S.bags.push({ uid: S.nextUid++, itemId: cls.extraBag, x: 4, y: 2, rot: 0, inGrid: true });
            cls.startItems.forEach((id, idx) => {
                S.items.push({ uid: S.nextUid++, itemId: id, x: 2 + idx * 2, y: 2, rot: 0, inGrid: true });
            });
            unlockCodex([cls.startBag, cls.extraBag, ...cls.startItems]);
            refreshShop(S, true);
            BpAudio.playBgm("shop_bgm");
            flashBanner(`${cls.name}${S.dailySeed ? " [오늘의 도전]" : S.online ? " [온라인 결투]" : ""} 출발! 아이템을 끌어 가방에 넣고 별(★)과 조합식을 맞춰 보세요.`, 3.5);
            updateScoreUI();
            saveRun();
        }

        function updateScoreUI() {
            if (D) { api.status(`친구 대전 · R${S.round} · 나 ${S.wins} : ${5 - S.lives} ${D.foe}`); return; }
            const sc = S.wins * 100 + S.round * 15 + S.lives * 20;
            api.score(sc);
            api.record(sc);
            const cls = CLASSES.find((x) => x.id === S.classId);
            api.status(`${cls ? cls.name : ""} · R${S.round} · ${S.wins}/${S.targetWins}승 · 목숨 ${S.lives}`);
        }

        // 전투 시작
        function beginBattle() {
            if (S.phase !== "shop") return;
            hoverItem = null; // 전투 중에는 기여도 표를 먼저 보여 줌
            const unplaced = S.items.filter((x) => !x.inGrid);
            if (D) { submitDuelBuild(); return; }
            if (!S.items.some((x) => x.inGrid)) {
                BpAudio.sfx("error");
                flashBanner("가방 안에 최소 1개 이상의 아이템을 넣어야 결투를 시작할 수 있습니다!", 2.2);
                return;
            }
            if (unplaced.length > 0) {
                flashBanner(`보관함에 둔 아이템 ${unplaced.length}개는 이번 전투에 참여하지 않습니다.`, 1.8);
            }
            const rng = S.dailySeed ? makeSeededRng(S.dailySeed + S.round * 7919) : Math.random;
            let foeData = null;
            if (S.online) {
                const g = Ghost.ready[S.round];
                if (g) foeData = { name: g.name, artKey: "hero_" + g.classId, classId: g.classId, npcLines: PVP_LINES, bags: g.bags, items: g.items, human: true };
                Ghost.send(S, myNick());
            }
            if (!foeData) foeData = generateEnemyBuild(S.round, rng, !!S.dailySeed || S.online);
            recordGhost(S.round, S.classId, S.bags, S.items);
            S.pending = { foe: foeData, seed: S.dailySeed ? S.dailySeed + S.round * 7907 : 1 + Math.floor(Math.random() * 1e9) };
            launchBattle(foeData);
            saveRun();
            if (S.online) flashBanner(foeData.human ? `다른 모험가 [${foeData.name}] 님의 배낭과 겨룹니다!` : "이번 라운드에는 다른 사람의 배낭이 없어 컴퓨터와 겨룹니다.", 2.6);
        }

        function launchBattle(foeData) {
            const cls = CLASSES.find((x) => x.id === S.classId);
            const playerF = createFighter(D || S.online ? myNick() : cls ? cls.name : "모험가", S.classId, S.round, S.bags, S.items, false);
            const enemyF = createFighter(foeData.name, foeData.classId, S.round, foeData.bags, foeData.items, true);
            // 라운드별 아레나 환경 변이체 (후반 메타 고착화 완화)
            const ARENA_MODS = [
                { name: "맑은 결투장", apply: () => {} },
                { name: "🔥 작열의 날 (열기+2)", apply: (f) => { f.buffs.heat += 2; } },
                { name: "🛡 철벽의 장 (시작 방어+10)", apply: (f) => { f.block += 10; } },
                { name: "✦ 마나의 폭풍 (마나+2)", apply: (f) => { f.buffs.mana += 2; } },
                { name: "🍀 행운의 별빛 (행운+2)", apply: (f) => { f.buffs.luck += 2; } },
                { name: "💨 축복의 바람 (스태미나 회복+20%)", apply: (f) => { f.stamRegen *= 1.2; } },
            ];
            const arenaMod = ARENA_MODS[(S.round + ((S.dailySeed || S.duelSeed || 0) % 6)) % ARENA_MODS.length];
            arenaMod.apply(playerF);
            arenaMod.apply(enemyF);
            const foeLines = foeData.npcLines || (ENEMY_ARCHETYPES.find((a) => foeData.name.startsWith(a.name)) || ENEMY_ARCHETYPES[0]).lines;
            battle = {
                born: performance.now(), // 단추를 두 번 누르는 것을 막을 기준 시각
                foeLines, player: playerF, enemy: enemyF, foeData, arenaModName: arenaMod.name,
                time: 0, done: false, win: false, events: [],
                pShake: 0, eShake: 0, pLunge: 0, eLunge: 0,
                pSpeech: null, eSpeech: null, eLowSpoken: false, pLowSpoken: false,
            };
            battle.acc = 0; peek = false;
            battle.rng = makeSeededRng(D ? 1 : S.pending ? S.pending.seed : 1);
            if (D) { // 두 화면이 같은 난수 · 같은 순서로 계산 (먼저 움직이는 사람은 라운드마다 바뀜)
                battle.duel = true;
                battle.rng = makeSeededRng(S.duelSeed + S.round * 7919);
                battle.flip = (D.slot + S.round) % 2 === 0;
            }
            if (foeLines.start && foeLines.start.length) battle.eSpeech = { text: foeLines.start[Math.floor(Math.random() * foeLines.start.length)], timer: 2.6 };
            battle.pSpeech = { text: cls ? `${cls.name}, 출전합니다!` : "승부다!", timer: 2.2 };
            S.phase = "battle";
            projectiles = []; floatTexts = [];
            const isClutch = S.wins >= S.targetWins - 1 || S.lives <= 1;
            BpAudio.playBgm(isClutch ? "boss_bgm" : "battle_bgm");
            BpAudio.sfx("door");
        }

        // 인접 조합 체크 및 합체
        function craftAdjacent() {
            const pairs = findCraftPairs(S.items);
            const craftedNames = [];
            for (const pr of pairs) {
                const keepX = pr.a.x, keepY = pr.a.y;
                S.items = S.items.filter((it) => it.uid !== pr.a.uid && it.uid !== pr.b.uid);
                const newInst = { uid: S.nextUid++, itemId: pr.out, x: keepX, y: keepY, rot: 0, inGrid: true };
                // 원래 자리에 들어가면 그대로 두고, 크기가 커져 안 들어가면 가방 안 빈 자리 탐색 후 보관함으로
                let placed = false;
                for (let r = 0; r < 4 && !placed; r++) {
                    const chk = checkPlacement(pr.out, r, keepX, keepY, S.bags, S.items, newInst.uid);
                    if (chk.ok && !chk.swapItem) { newInst.rot = r; placed = true; }
                }
                for (let y = 0; y < GH && !placed; y++) {
                    for (let x = 0; x < GW && !placed; x++) {
                        for (let r = 0; r < 4 && !placed; r++) {
                            const chk = checkPlacement(pr.out, r, x, y, S.bags, S.items, newInst.uid);
                            if (chk.ok && !chk.swapItem) { newInst.x = x; newInst.y = y; newInst.rot = r; placed = true; }
                        }
                    }
                }
                if (!placed) assignStoragePos(newInst);
                S.items.push(newInst);
                unlockCodex([pr.out]);
                craftedNames.push(ITEMS[pr.out].name);
            }
            return craftedNames;
        }

        // 전투 종료 후 다음 라운드 전환 + 인접 조합 합체 실행!
        function proceedNextRound() {
            if (!battle) return;
            if (battle.win) { S.wins++; S.streak = (S.streak || 0) + 1; }
            else { S.lives--; S.streak = 0; }
            if (battle.foeData.human && !D) addRecord(battle.win ? "gw" : "gl");
            S.pending = null;
            updateScoreUI();

            if (D && (S.lives <= 0 || S.wins >= S.targetWins)) { endDuel(S.wins >= S.targetWins ? "win" : "lose"); return; }
            if (S.lives <= 0) {
                S.phase = "gameover"; rankState = "idle"; rankMsg = "";
                clearSave();
                BpAudio.stopBgm();
                BpAudio.sfx("round_lose");
                return;
            }
            if (S.wins >= S.targetWins) {
                if (!S.hofRecorded) {
                    S.hofRecorded = true;
                    const cls = CLASSES.find((c) => c.id === S.classId);
                    recordHallOfFame({
                        date: todaySeedInfo().label,
                        daily: !!S.dailySeed,
                        className: cls ? cls.name : S.classId,
                        wins: S.wins,
                        round: S.round,
                        lives: S.lives,
                        items: S.items.filter((x) => x.inGrid).slice(0, 6).map((x) => x.itemId),
                    });
                }
                S.phase = "gameover"; rankState = "idle"; rankMsg = "";
                clearSave();
                BpAudio.stopBgm();
                BpAudio.sfx("run_victory");
                return;
            }

            const craftedNames = craftAdjacent();

            S.round++;
            shopNpcIdx = (S.round - 1) % SHOP_NPCS.length;
            shopNpcLine = SHOP_NPCS[shopNpcIdx].idle[0];
            shopNpcTimer = 0;
            const streakBonus = (S.streak || 0) >= 2 ? Math.min(3, S.streak - 1) : 0;
            S.gold += 8 + Math.min(5, Math.floor(S.round / 2)) + streakBonus;
            S.rerollsThisRound = 0;
            S.anvilUsed = false;
            undoStack = [];
            battle = null;
            refreshShop(S, true);
            BpAudio.playBgm("shop_bgm");
            if (S.online) Ghost.find(S.round, S.wins);
            if (D) D.deadline = Date.now() + 75000;

            // 5라운드 진입 시 서브클래스 전직 유물 선택 이벤트 발동!
            if (S.round >= 5 && !S.relicChosen) {
                S.phase = "relic";
                BpAudio.sfx("relic");
                flashBanner("👑 5라운드 달성! 전직 유물 2종 중 하나를 무료로 선택하세요!", 3.5);
                saveRun();
                return;
            }
            S.phase = "shop";
            if (craftedNames.length) {
                BpAudio.sfx("craft_done");
                flashBanner(`✦ 조합 완성! [${craftedNames.join(", ")}] 제작 성공!`, 3.4);
                for (let i = 0; i < 28; i++) {
                    particles.push({ x: GX + 160, y: GY + 140, vx: (Math.random() - 0.5) * 180, vy: (Math.random() - 0.7) * 180, life: 0.9, col: "#ffd66b" });
                }
            } else {
                flashBanner(`라운드 ${S.round} 정비 시작! 골드가 지급되었습니다.`, 1.8);
            }
            saveRun();
        }

        function resumeSolo() {
            if (!loadRun()) return false;
            updateScoreUI();
            BpAudio.playBgm("shop_bgm");
            if (S.pending) { try { launchBattle(S.pending.foe); } catch { S.pending = null; S.phase = "shop"; battle = null; } }
            return true;
        }
        // 사람과 겨룬 전적 (이 기기에만 저장): gw·gl 온라인 결투, dw·dl 친구 대전
        const REC_KEY = "game.backpack.pvp";
        const getRecord = () => { try { return { gw: 0, gl: 0, dw: 0, dl: 0, ...JSON.parse(localStorage.getItem(REC_KEY) || "{}") }; } catch { return { gw: 0, gl: 0, dw: 0, dl: 0 }; } };
        function addRecord(k) { const r = getRecord(); r[k]++; try { localStorage.setItem(REC_KEY, JSON.stringify(r)); } catch { /* 무시 */ } }

        // ================= 친구 대전 =================
        // 다른 창(메신저 등)을 보고 있을 때 웹판 탭 제목으로 알림
        let oldTitle = "";
        const showTitle = () => { if (!document.hidden && oldTitle) { document.title = oldTitle; oldTitle = ""; } };
        function notify(msg) { if (!document.hidden || typeof GameHub === "undefined" || !GameHub.web) return; oldTitle = oldTitle || document.title; document.title = "🔔 " + msg; }
        // 새로 고침하거나 폰이 탭을 닫았다 열어도 대전으로 돌아오게 이 탭에만 기억
        const KEEP_KEY = "game.backpack.duel";
        function keepDuel() {
            if (!D || drag) return;
            try { if (D.st === "over") sessionStorage.removeItem(KEEP_KEY); else sessionStorage.setItem(KEEP_KEY, JSON.stringify({ at: Date.now(), D, S })); } catch { /* 무시 */ }
        }
        function restoreDuel() {
            let k = null;
            try { k = JSON.parse(sessionStorage.getItem(KEEP_KEY) || "null"); sessionStorage.removeItem(KEEP_KEY); } catch { /* 무시 */ }
            if (!k || !k.D || !k.S || k.D.ver !== DUEL_VER || Date.now() - k.at > 240000) return false;
            D = k.D; S = k.S; undoStack = [];
            clearInterval(duelTimer); duelTimer = setInterval(duelTick, 500);
            if (D.st === "host") { openLobby("duel"); showRoom(D.code); return true; }
            if (D.st === "pickwait") sendDuel(0, D.cls, "[]", "[]");
            if (D.st === "play") {
                updateScoreUI();
                BpAudio.playBgm("shop_bgm");
                if (S.phase === "duelwait") sendDuel(S.round, S.classId, packList(S.bags), packList(S.items.filter((x) => x.inGrid)));
                if (S.phase === "battle" || S.phase === "result") launchBattle(D.foeBuild);
            }
            flashBanner(`[${D.foe}] 님과의 대전으로 돌아왔습니다!`, 2.6);
            return true;
        }
        // 상태 D.st: host(친구 기다림) → pick(직업 고르기) → pickwait → play → over
        const DUEL_LINK = "https://hunterkmyp.github.io/backpack/?room=";
        let duelTimer = 0, polling = false, lastPoll = 0, lastLeaveCheck = 0, leaveArm = 0;
        const foeSlot = () => 1 - D.slot;
        const duelDoc = (round, slot) => `${D.g}_${round}_${slot}`;

        async function hostRoom(nick) {
            const seed = 1 + Math.floor(Math.random() * 1e9);
            for (let i = 0; i < 5; i++) {
                const code = String(100000 + Math.floor(Math.random() * 900000));
                if (!(await Room.put("room", code, { s: fsInt(seed), t: fsInt(Date.now()) }))) continue; // 이미 쓰인 번호
                await Room.put(`room/${code}/p`, "0", { n: fsStr(nick), v: fsInt(DUEL_VER), k: fsStr(newToken()) });
                return { code, seed, slot: 0 };
            }
            throw new Error("번호");
        }
        async function joinRoom(code, nick) {
            const r = await Room.get(code);
            if (!r || Date.now() - fsGet(r, "t") > 3600000) return "그런 방이 없습니다. 번호를 확인해 주세요.";
            const h = await Room.get(`${code}/p/0`);
            if (!h || (await Room.get(`${code}/p/x0`))) return "방을 만든 사람이 나갔습니다.";
            if (fsGet(h, "v") !== DUEL_VER) return "두 사람의 게임 버전이 다릅니다. 둘 다 새로 고침해 주세요.";
            if (!(await Room.put(`room/${code}/p`, "1", { n: fsStr(nick), v: fsInt(DUEL_VER), k: fsStr(newToken()) }))) return "이미 두 명이 찬 방입니다.";
            return { code, seed: fsGet(r, "s"), slot: 1, foe: showNick(fsGet(h, "n")) };
        }
        function openDuel(r) {
            D = { ...r, ver: DUEL_VER, foe: r.foe || "", g: 1, st: r.slot ? "pick" : "host", deadline: 0, waitFrom: Date.now(), netBad: false };
            S.phase = "select"; battle = null; drag = null; undoStack = [];
            clearInterval(duelTimer);
            duelTimer = setInterval(duelTick, 500);
            if (r.slot) startPick();
        }
        function startPick() {
            D.st = "pick"; D.deadline = Date.now() + 60000; D.foeClass = "";
            S.phase = "select"; battle = null; S.wins = 0; S.lives = 5; S.round = 1;
            closeLobby();
            BpAudio.playBgm("title_bgm"); BpAudio.sfx("tactic");
            flashBanner(`[${D.foe}] 님과 친구 대전! 직업을 고르세요.`, 3);
            notify("친구가 들어왔어요!");
        }
        function pickDuelClass(id) {
            if (!D || D.st !== "pick") return;
            D.st = "pickwait"; D.cls = id; D.waitFrom = Date.now();
            sendDuel(0, id, "[]", "[]");
        }
        // 내 제출물 올리기 (끊기면 될 때까지 다시)
        function sendDuel(round, c, b, i) {
            const d = D, id = duelDoc(round, D.slot), k = newToken();
            const go = () => { if (D !== d) return; Room.put(`room/${d.code}/d`, id, { c: fsStr(c), b: fsStr(b), i: fsStr(i), k: fsStr(k) }).then(() => { d.netBad = false; }).catch(() => { d.netBad = true; setTimeout(go, 3000); }); };
            go();
        }
        function cancelDrag() {
            const d = drag;
            drag = null;
            if (!d || d.kind === "shop") return;
            if (d.kind === "bag") {
                if (d.orig) { d.obj.x = d.orig.x; d.obj.y = d.orig.y; d.obj.rot = d.orig.rot; S.bags.push(d.obj); }
                else { assignStoragePos(d.obj); if (!S.items.includes(d.obj)) S.items.push(d.obj); }
            } else if (d.orig && d.orig.inGrid) Object.assign(d.obj, { inGrid: true, x: d.orig.x, y: d.orig.y, rot: d.orig.rot });
            else assignStoragePos(d.obj);
        }
        function submitDuelBuild() {
            if (!D || S.phase !== "shop") return;
            cancelDrag();
            if (!S.items.some((x) => x.inGrid) && S.items.length) autoPackTray();
            S.phase = "duelwait"; D.waitFrom = Date.now(); lastPoll = 0;
            BpAudio.sfx("lock");
            sendDuel(S.round, S.classId, packList(S.bags), packList(S.items.filter((x) => x.inGrid)));
        }
        function endDuel(res) {
            D.st = "over"; D.res = res; S.phase = "gameover";
            addRecord(res === "lose" ? "dl" : "dw");
            keepDuel();
            BpAudio.stopBgm();
            BpAudio.sfx(res === "lose" ? "round_lose" : "run_victory");
        }
        function leaveDuel() {
            if (!D) return;
            const d = D;
            D = null;
            clearInterval(duelTimer);
            closeLobby();
            try { sessionStorage.removeItem(KEEP_KEY); } catch { /* 무시 */ }
            Room.put(`room/${d.code}/p`, "x" + d.slot, { n: fsStr("-"), v: fsInt(DUEL_VER), k: fsStr("leave") }).catch(() => {});
        }
        function quitDuel() { leaveDuel(); battle = null; drag = null; mode = "solo"; if (resumeSolo()) flashBanner("혼자 하던 모험으로 돌아왔습니다.", 2.4); else { S.phase = "select"; S.targetWins = 10; BpAudio.playBgm("title_bgm"); } }
        function duelRematch() {
            if (!D || D.res === "left") return;
            D.g++;
            startPick();
            flashBanner("다시 대결! 상대도 [다시 대결]을 누르면 시작합니다.", 3);
        }
        function takeRelic(rid) { // 시간이 다 되면 첫째 유물을 자동으로 받음
            const ni = { uid: S.nextUid++, itemId: rid, x: 0, y: 0, rot: 0, inGrid: false };
            S.items.push(ni); assignStoragePos(ni);
            S.relicChosen = true; S.phase = "shop";
        }
        function duelTick() {
            if (!D) return;
            keepDuel();
            const now = Date.now(), d = D;
            if (d.st === "pick" && now > d.deadline && d.g === 1) pickDuelClass(CLASSES[Math.floor(Math.random() * CLASSES.length)].id);
            if (d.st === "play") {
                if (S.phase === "relic" && now > d.deadline) takeRelic((CLASSES.find((c) => c.id === S.classId) || CLASSES[0]).relics[0]);
                if (S.phase === "shop" && now > d.deadline) submitDuelBuild();
                if (S.phase === "result") { if (!battle.resAt) battle.resAt = now; else if (now - battle.resAt > 12000) proceedNextRound(); }
            }
            const waiting = d.st === "host" || d.st === "pickwait" || (d.st === "play" && S.phase === "duelwait");
            const wantLeave = d.st !== "host" && !(d.st === "over" && d.res === "left") && now - lastLeaveCheck > (waiting ? 6000 : 12000);
            if (polling || !(wantLeave || (waiting && now - lastPoll > 2000))) return;
            polling = true;
            (async () => {
                if (waiting) {
                    lastPoll = now;
                    if (d.st === "host") {
                        const f = await Room.get(`${d.code}/p/1`);
                        if (D === d && f) { d.foe = showNick(fsGet(f, "n")); if (fsGet(f, "v") === DUEL_VER) startPick(); }
                    } else {
                        const pick = d.st === "pickwait", round = pick ? 0 : S.round, g = d.g;
                        const f = await Room.get(`${d.code}/d/${duelDoc(round, foeSlot())}`);
                        if (D !== d || d.g !== g) return;
                        if (!f) { /* 아직 안 냄 */ }
                        else if (pick && d.st === "pickwait") {
                            d.foeClass = fsGet(f, "c"); d.st = "play"; d.deadline = Date.now() + 90000;
                            initNewRun(d.cls);
                            notify("대전 시작!");
                        } else if (!pick && S.phase === "duelwait" && S.round === round) {
                            const b = unpackBuild(fsGet(f, "c"), fsGet(f, "b"), fsGet(f, "i"), 0);
                            if (!b) { d.badFoe = true; endDuel("left"); return; }
                            d.foeBuild = { name: d.foe, artKey: "hero_" + b.classId, classId: b.classId, npcLines: PVP_LINES, bags: b.bags, items: b.items, human: true };
                            launchBattle(d.foeBuild);
                            notify("결투 시작!");
                        }
                    }
                }
                // 상대가 나갔는지. 이미 받은 제출물이 있으면 그 전투까지는 진행
                if (wantLeave && D === d) {
                    lastLeaveCheck = now;
                    const x = await Room.get(`${d.code}/p/x${foeSlot()}`);
                    if (D === d && x && S.phase !== "battle" && S.phase !== "result") {
                        if (d.st === "over") { d.foeGone = true; } else endDuel("left");
                    }
                }
                d.netBad = false;
            })().catch(() => { d.netBad = true; }).finally(() => { polling = false; });
        }

        // ---------- 닉네임 · 방 창 (글자 입력이 있어 HTML 로) ----------
        let lobbyEl = null;
        function closeLobby() { if (lobbyEl) { lobbyEl.remove(); lobbyEl = null; } }
        function showRoom(code) {
            const q = (k) => lobbyEl.querySelector(`[data-${k}]`);
            q("form").style.display = "none"; q("room").style.display = ""; q("num").textContent = code; q("close").textContent = "방 닫기";
        }
        function openLobby(kind, code = "") {
            closeLobby();
            const el = (lobbyEl = document.createElement("div"));
            el.style.cssText = "position:fixed;inset:0;z-index:9998;display:flex;align-items:center;justify-content:center;background:#0a0605b0;font-family:BpBatang,'Malgun Gothic',serif;font-weight:bold;color:#2a1a10";
            const bs = "font:inherit;color:#fff3d0;border:2px solid #c8963a;border-radius:6px;padding:10px 14px;cursor:pointer;background:";
            const is = "font:inherit;box-sizing:border-box;width:100%;padding:9px;border:2px solid #8a5a20;border-radius:5px;background:#fff6dc;color:#2a1a10;text-align:center";
            el.innerHTML = `<div role="dialog" aria-label="${kind === "duel" ? "친구 대전" : "온라인 결투"}" style="box-sizing:border-box;width:min(400px,94vw);max-height:94vh;overflow:auto;padding:18px 22px;background:#ecd9ab;border:4px solid #7a5230;border-radius:8px;box-shadow:0 8px 30px #000a;font-size:15px;line-height:1.5">
                <div style="font-size:21px;text-align:center;margin-bottom:8px">${kind === "duel" ? "친구 대전" : "온라인 결투"}</div>
                <div data-form>
                <label style="display:block">닉네임<input data-nick maxlength="12" placeholder="닉네임 (12자까지)" style="${is}"></label>
                ${kind === "duel" ? `<button data-host style="${bs}#8a2030;width:100%;margin-top:12px">방 만들기</button>
                <div style="display:flex;gap:8px;margin-top:12px"><input data-code inputmode="numeric" maxlength="6" placeholder="방 번호 6자리" aria-label="방 번호" style="${is}"><button data-join style="${bs}#2a4a8a;white-space:nowrap">들어가기</button></div>
                <p style="font-size:13px;margin:12px 0 0">두 사람의 상점에는 같은 물건이 나옵니다. 라운드마다 75초 안에 배낭을 꾸미고, 5승을 먼저 하면 이깁니다.</p>`
                : `<p style="font-size:13px;margin:10px 0">전투를 시작할 때마다 내 닉네임 · 직업 · 배낭이 온라인에 저장되어 다른 사람의 상대로 나옵니다.</p><button data-ok style="${bs}#2f6a3c;width:100%">좋아요</button>`}
                </div>
                <div data-room style="display:none;text-align:center">친구에게 이 번호를 알려 주세요<div data-num style="font-size:44px;letter-spacing:6px;line-height:1.3"></div><button data-copy style="${bs}#2a4a8a">초대 링크 복사</button><p style="margin:10px 0 0">친구를 기다리는 중…</p></div>
                <div data-msg role="status" style="min-height:22px;margin-top:8px;text-align:center;color:#8a1a1a"></div>
                <button data-close style="${bs}#5a3c26;width:100%">닫기</button></div>`;
            const $ = (k) => el.querySelector(`[data-${k}]`), msg = (t) => { $("msg").textContent = t; };
            for (const ev of ["keydown", "keyup", "keypress", "mousedown", "mouseup"]) el.addEventListener(ev, (e) => { if (ev[0] === "k" || e.target !== el) e.stopPropagation(); });
            $("nick").value = myNick(); if (code) $("code").value = code;
            const nickOk = () => {
                const n = cleanNick($("nick").value);
                if (!n) { msg("닉네임을 적어 주세요"); $("nick").focus(); return ""; }
                if (BAD_NICK.test(n)) { msg("쓸 수 없는 닉네임입니다"); return ""; }
                try { localStorage.setItem(NICK_KEY, n); } catch { /* 무시 */ }
                return n;
            };
            let busy = false;
            const run = async (f) => { if (busy) return; const n = nickOk(); if (!n) return; busy = true; msg("연결하는 중…"); try { await f(n); } catch (e) { if (lobbyEl === el) msg(/403/.test(e.message) ? "서버가 거절했습니다. (Firebase 규칙 확인 필요)" : "연결하지 못했습니다. 인터넷을 확인해 주세요."); } busy = false; };
            $("close").onclick = () => { if (D && D.st === "host") quitDuel(); else { closeLobby(); if (!D && (mode === "duel" || !myNick())) mode = "solo"; } };
            if (kind === "duel") {
                $("host").onclick = () => run(async (n) => {
                    const r = await hostRoom(n);
                    if (lobbyEl !== el) return;
                    openDuel(r); msg(""); showRoom(r.code);
                });
                $("join").onclick = () => run(async (n) => {
                    const c = $("code").value.replace(/\D/g, "");
                    if (c.length !== 6) { msg("방 번호 6자리를 적어 주세요"); return; }
                    const r = await joinRoom(c, n);
                    if (lobbyEl !== el) return;
                    if (typeof r === "string") msg(r); else openDuel(r);
                });
                $("code").onkeydown = (e) => { if (e.key === "Enter") $("join").click(); };
                $("copy").onclick = async () => { const link = DUEL_LINK + $("num").textContent; try { await navigator.clipboard.writeText(link); msg("링크를 복사했습니다"); } catch { msg(link); } };
            } else {
                $("ok").onclick = () => { if (nickOk()) { mode = "online"; closeLobby(); } };
            }
            (canvas.parentElement || document.body).appendChild(el);
            if (!myNick() && !matchMedia("(pointer:coarse)").matches) $("nick").focus();
        }
        const QUIT_BTN = { x: 700, y: 12, w: 80, h: 27 };
        const FORFEIT_BTN = { x: 585, y: 332, w: 200, h: 42 };
        const DUEL_AGAIN = { x: W / 2 - 210, y: 454, w: 196, h: 44 }, DUEL_HOME = { x: W / 2 + 14, y: 454, w: 196, h: 44 };
const foeSlow = () => D && (S.phase === "duelwait" ? Date.now() > Math.max(D.deadline, D.waitFrom) + 45000 : D.st === "pickwait" && Date.now() - D.waitFrom > (D.g > 1 ? 120000 : 75000));
        // 친구 대전 중에만 쓰는 단추. 처리했으면 true
        function duelClick(p) {
            if (!D) return false;
            if (D.st !== "host" && ptIn(p.x, p.y, QUIT_BTN)) {
                if (uiT - leaveArm < 3) quitDuel(); else { leaveArm = uiT; flashBanner("한 번 더 누르면 나갑니다. (상대의 승리가 됩니다)", 2.6); }
                BpAudio.sfx("lock"); return true;
            }
            if (S.phase === "duelwait") { if (foeSlow() && ptIn(p.x, p.y, FORFEIT_BTN)) endDuel("left"); return true; }
            if (S.phase === "select") {
                if (D.st === "pickwait" && foeSlow() && ptIn(p.x, p.y, { x: W / 2 - 100, y: 548, w: 200, h: 36 })) { quitDuel(); return true; }
                if (D.st === "pick") CLASSES.forEach((cls, i) => { if (ptIn(p.x, p.y, { x: 34 + i * 228, y: 150, w: 214, h: 382 })) { BpAudio.sfx("buy"); pickDuelClass(cls.id); } });
                return true;
            }
            if (S.phase === "gameover") {
                if (ptIn(p.x, p.y, DUEL_HOME)) { BpAudio.sfx("buy"); quitDuel(); }
                else if (ptIn(p.x, p.y, DUEL_AGAIN) && D.res !== "left" && !D.foeGone) duelRematch();
                return true;
            }
            return false;
        }
        const secsLeft = () => Math.max(0, Math.ceil((D.deadline - Date.now()) / 1000));
        function drawDuelBar() { // 상단 막대의 점수판과 제한 시간
            if (!D || D.st === "host") return;
            btn("red", QUIT_BTN.x, QUIT_BTN.y, QUIT_BTN.w, QUIT_BTN.h);
            txt(uiT - leaveArm < 3 && leaveArm ? "정말?" : "나가기", QUIT_BTN.x + QUIT_BTN.w / 2, QUIT_BTN.y + 6, "#fff3d0", 12, "center", true);
            if (S.phase === "shop" || S.phase === "relic") {
                const n = secsLeft(), hot = n <= 15;
                btn(hot ? "red" : "wood", 596, 50, 156, 31);
                txt(`⏱ ${n}초 남음`, 674, 57, hot && uiT % 1 < 0.5 ? "#ffffff" : "#ffe6a8", 13.5, "center", true);
                if (hot && n !== D.beep) { D.beep = n; BpAudio.sfx("lock"); }
            }
            if (D.netBad) { rrect(W / 2 - 130, 50, 260, 24, 5, "#7a1a1ae8", "#ffb0a0"); txt("연결이 불안정합니다. 다시 시도 중…", W / 2, 54, "#ffffff", 11, "center", true); }
        }
        function drawDuelWait() {
            panel(SHOP_X - 5, SHOP_Y - 5, SHOP_W + 10, SHOP_H + 10);
            const cx = SHOP_X + SHOP_W / 2;
            txt("준비 완료!", cx, SHOP_Y + 28, "#ffd66b", 22, "center", true);
            person("hero_" + S.classId, cx - 110, SHOP_Y + 200, 130, false, { t: uiT });
            person("hero_" + (D.foeClass || "ranger"), cx + 110, SHOP_Y + 200, 130, true, { t: uiT + 1, alpha: 0.55 + Math.sin(uiT * 3) * 0.25 });
            txt("VS", cx, SHOP_Y + 122, "#ffd66b", 22, "center", true);
            fit(`[${D.foe}] 님이 배낭을 꾸미는 중${".".repeat(1 + Math.floor(uiT * 2) % 3)}`, cx, SHOP_Y + 210, "#f4eefb", 14, "center", true, SHOP_W - 50);
            if (foeSlow()) {
                txt("상대가 응답하지 않습니다", cx, SHOP_Y + 6, "#ffb0a0", 12, "center", true);
                btn("gold", FORFEIT_BTN.x, FORFEIT_BTN.y, FORFEIT_BTN.w, FORFEIT_BTN.h);
                txt("기다리지 않고 끝내기", cx, FORFEIT_BTN.y + 13, "#1d1a26", 13, "center", true);
            }
        }
        function drawDuelOver() {
            ctx.fillStyle = "#0a0605b0"; ctx.fillRect(0, 48, W, H - 48);
            const won = D.res !== "lose";
            if (won) { glow(W / 2, 200, 420, "#ffc040", 0.35); motes(0, 40, W, H - 40, uiT * 2, "#ffd66b", 60); }
            panel(W / 2 - 262, 108, 524, 416, "panel", 28);
            txt(won ? "👑 친구 대전 승리!" : "💀 친구 대전 패배", W / 2, 140, won ? "#ffd66b" : "#ff9a9a", 25, "center", true);
            fit(D.badFoe ? "상대의 배낭 정보가 올바르지 않아 대전을 끝냈습니다." : D.res === "left" ? "상대가 나갔거나 응답이 없어 대전이 끝났습니다." : `${S.round}라운드 만에 승부가 났습니다.`, W / 2, 180, "#e8d8b0", 13, "center", true, 480);
            person("hero_" + S.classId, W / 2 - 130, 400, 190, false, { t: uiT, rot: won ? 0 : -0.12 });
            person("hero_" + (D.foeClass || "ranger"), W / 2 + 130, 400, 190, true, { t: uiT + 1, rot: won ? -0.12 : 0 });
            txt(`${S.wins} : ${5 - S.lives}`, W / 2, 280, "#ffd66b", 34, "center", true);
            txt(`친구 대전 전적 ${getRecord().dw}승 ${getRecord().dl}패`, W / 2, 434, "#d8c8a8", 11.5, "center", true);
            fit(myNick(), W / 2 - 130, 412, "#b8f0b8", 14, "center", true, 200); fit(D.foe, W / 2 + 130, 412, "#ffb0a0", 14, "center", true, 200);
            const again = D.res !== "left" && !D.foeGone;
            btn(again ? "red" : "off", DUEL_AGAIN.x, DUEL_AGAIN.y, DUEL_AGAIN.w, DUEL_AGAIN.h);
            txt(again ? "⚔ 다시 대결" : "상대가 나갔습니다", DUEL_AGAIN.x + 98, 468, "#fff3d0", 14, "center", true);
            btn("gold", DUEL_HOME.x, DUEL_HOME.y, DUEL_HOME.w, DUEL_HOME.h);
            txt("처음으로", DUEL_HOME.x + 98, 468, "#1d1a26", 14, "center", true);
        }

        // 모루 제련 (같은 등급의 다른 아이템으로 1회 확정 변환)
        function transmuteItem(inst) {
            if (S.anvilUsed) { BpAudio.sfx("error"); flashBanner("모루 제련은 라운드당 1번만 사용할 수 있습니다.", 1.8); return false; }
            const def = ITEMS[inst.itemId];
            if (!def || def.isBag) { BpAudio.sfx("error"); flashBanner("가방은 제련할 수 없습니다.", 1.6); return false; }
            const cands = Object.values(ITEMS).filter((it) => !it.shopHidden && !it.isBag && it.id !== inst.itemId && (it.rarity === def.rarity || (def.crafted && it.rarity === "rare")));
            const focusCands = S.focusTag ? cands.filter((it) => it.tags.includes(S.focusTag)) : [];
            const pool = focusCands.length ? focusCands : cands;
            if (!pool.length) return false;
            undoStack = []; // 제련 결과는 되돌릴 수 없음
            const pick = pool[Math.floor(Math.random() * pool.length)];
            inst.itemId = pick.id;
            inst.rot = 0;
            assignStoragePos(inst);
            S.anvilUsed = true;
            unlockCodex([pick.id]);
            BpAudio.sfx("anvil");
            flashBanner(`⚒ 모루 제련 완료! [${def.name}] → [${pick.name}]`, 2.4);
            saveRun();
            return true;
        }

        // 백팩 배틀즈 단점 개선: 보관함 아이템 원클릭 자동 배치 (가방 정리 피로도 완화)
        // 가방 안의 아이템을 모두 보관함으로
        function evacuateAll() {
            if (!S.items.some((it) => it.inGrid)) return;
            pushUndo();
            S.items.forEach((it) => { if (it.inGrid) assignStoragePos(it); });
            BpAudio.sfx("undo");
            flashBanner("모든 아이템을 임시 보관함으로 내려놓았습니다.", 1.6);
            saveRun();
        }
        function autoPackTray() {
            const tray = S.items.filter((it) => !it.inGrid && !ITEMS[it.itemId].isBag)
                .sort((a, b) => ITEMS[b.itemId].cells.length - ITEMS[a.itemId].cells.length);
            if (!tray.length) {
                BpAudio.sfx("error");
                flashBanner("보관함에 배치할 장비가 없습니다.", 1.4);
                return;
            }
            pushUndo();
            let packed = 0;
            for (const it of tray) {
                let placed = false;
                for (let r = 0; r < 4 && !placed; r++) {
                    for (let y = 0; y < GH && !placed; y++) {
                        for (let x = 0; x < GW && !placed; x++) {
                            const chk = checkPlacement(it.itemId, r, x, y, S.bags, S.items, it.uid);
                            if (chk.ok && !chk.swapItem) {
                                it.x = x; it.y = y; it.rot = r; it.inGrid = true;
                                placed = true; packed++;
                            }
                        }
                    }
                }
            }
            if (packed > 0) {
                BpAudio.sfx("sparkle");
                flashBanner(`✨ 자동 배치 완료! ${packed}개 장비를 넣었습니다. ⟳로 방향을 바꿀 수 있습니다.`, 2.0);
                saveRun();
            } else {
                undoStack.pop();
                BpAudio.sfx("error");
                flashBanner("빈 가방 공간이 부족합니다. 가방을 더 구매해 주세요!", 1.8);
            }
        }

        // 가방 치울 때 그 칸을 밟고 있던 아이템들을 안전하게 보관함으로 이동
        function evacuateUnsupportedItems() {
            const bagMap = buildBagMap(S.bags);
            for (const it of S.items) {
                if (!it.inGrid) continue;
                const sh = getRotShape(it.itemId, it.rot);
                let ok = true;
                for (const [dx, dy] of sh.cells) {
                    const gx = it.x + dx, gy = it.y + dy;
                    if (gx < 0 || gx >= GW || gy < 0 || gy >= GH || !bagMap[gy][gx]) { ok = false; break; }
                }
                if (!ok) assignStoragePos(it);
            }
        }

        // 같은 칸을 두 장비가 차지하면 나중 것을 보관함으로 (first 의 장비가 우선)
        function evacuateOverlaps(first) {
            const taken = new Set();
            for (const it of [...first, ...S.items.filter((x) => !first.includes(x))]) {
                if (!it.inGrid) continue;
                const cells = getRotShape(it.itemId, it.rot).cells.map(([dx, dy]) => `${it.x + dx},${it.y + dy}`);
                if (cells.some((k) => taken.has(k))) assignStoragePos(it);
                else cells.forEach((k) => taken.add(k));
            }
        }

        // ----------------------------------------------------------------
        // UI 버튼 & 히트 영역 정의
        // ----------------------------------------------------------------
        const SHOP_X = 438, SHOP_Y = 96, SHOP_W = 494, SHOP_H = 312;
        const TRAY_X = 32, TRAY_Y = 426, TRAY_W = 378, TRAY_H = 152;
        const INFO_X = 438, INFO_Y = 426, INFO_W = 494, INFO_H = 152;

        const SELL_BOX = { x: 758, y: 344, w: 80, h: 52 };
        const ANVIL_BOX = { x: 844, y: 344, w: 78, h: 52 };

        function getShopSlotRect(i) {
            return { x: SHOP_X + 12 + i * 95, y: SHOP_Y + 46, w: 88, h: 146 };
        }
        function ptIn(px, py, r) {
            return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
        }

        function toLogical(e) {
            const rect = canvas.getBoundingClientRect();
            return {
                x: ((e.clientX - rect.left) / (rect.width || 1)) * W,
                y: ((e.clientY - rect.top) / (rect.height || 1)) * H,
            };
        }

        // 상대 배낭 보기를 켠 동안에는 왼쪽 큰 격자가 상대 것으로 바뀜
        let peek = false;
        const PEEK_BTN = { x: 296, y: 51, w: 114, h: 28 };
        const peeking = () => peek && battle && (S.phase === "battle" || S.phase === "result");
        function withPeek(fn) {
            if (!peeking()) return fn();
            const b = S.bags, i = S.items;
            S.bags = battle.enemy.bags; S.items = battle.foeData.items;
            try { return fn(); } finally { S.bags = b; S.items = i; }
        }
        function pickAtGrid(gx, gy) {
            if (!bagOnlyMode) {
                const im = buildItemMap(S.items);
                if (im[gy] && im[gy][gx]) return { kind: "item", obj: im[gy][gx] };
            }
            const bm = buildBagMap(S.bags);
            if (bm[gy] && bm[gy][gx]) return { kind: "bag", obj: bm[gy][gx] };
            return null;
        }

        function pickAtTray(mx, my) {
            const list = S.items.filter((x) => !x.inGrid);
            for (let i = list.length - 1; i >= 0; i--) {
                const it = list[i];
                const r = { x: it.sx - 24, y: it.sy - 24, w: 48, h: 48 };
                if (ptIn(mx, my, r)) return it;
            }
            return null;
        }

        // 지금 돌릴 수 있는 아이템: 마우스를 올렸거나 마지막으로 누른 장비 (가방 제외)
        function rotTarget() {
            const it = S.phase === "shop" && hoverItem && hoverItem.inst;
            return it && !ITEMS[it.itemId].isBag && S.items.includes(it) ? it : null;
        }
        // 회전 단추(⟳) 위치: 아이템 맨 윗줄 오른쪽 칸 안 (마우스 화면에서만)
        function rotHandle() {
            if (drag || showCodexModal || showVolModal || (typeof GameHub !== "undefined" && GameHub.touch)) return null;
            const it = rotTarget();
            if (!it) return null;
            if (!it.inGrid) return { x: it.sx + 15, y: it.sy - 15, r: 10 };
            const cells = getRotShape(it.itemId, it.rot).cells;
            const top = Math.min(...cells.map((c) => c[1])), right = Math.max(...cells.filter((c) => c[1] === top).map((c) => c[0]));
            return { x: GX + (it.x + right + 1) * CELL - 12, y: GY + (it.y + top) * CELL + 12, r: 10 };
        }
        function drawRotateHint() {
            const h = rotHandle();
            if (h) {
                rrect(h.x - h.r, h.y - h.r, h.r * 2, h.r * 2, h.r, "#ffd66b", "#1d1a26", 2);
                txt("⟳", h.x, h.y - 9, "#1d1a26", 16, "center", true);
            }
            if (drag && !(typeof GameHub !== "undefined" && GameHub.touch)) {
                const w = 150, x = Math.max(4, Math.min(W - w - 4, mouse.x - w / 2)), y = mouse.y > H - 90 ? mouse.y - 72 : mouse.y + 44;
                rrect(x, y, w, 22, 11, "#1d1a26ee", "#ffd66b", 1.5);
                txt("⟳ 우클릭 · 휠 · R 회전", x + w / 2, y + 4, "#ffd66b", 11.5, "center", true);
            }
        }

        function rotateActive() {
            if (drag) {
                drag.rot = (drag.rot + 1) % 4;
                BpAudio.sfx("rotate");
                return;
            }
            const it = rotTarget();
            if (!it) return;
            const nr = (it.rot + 1) % 4;
            if (!it.inGrid) { pushUndo(); it.rot = nr; BpAudio.sfx("rotate"); saveRun(); return; }
            // 제자리에서 안 되면 가까운 칸(2칸 이내)으로 옮겨서 돌림
            const near = [];
            for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) near.push([dx, dy]);
            near.sort((a, b) => Math.abs(a[0]) + Math.abs(a[1]) - Math.abs(b[0]) - Math.abs(b[1]));
            for (const [dx, dy] of near) {
                const chk = checkPlacement(it.itemId, nr, it.x + dx, it.y + dy, S.bags, S.items, it.uid);
                if (chk.ok && !chk.swapItem) {
                    pushUndo();
                    it.rot = nr; it.x += dx; it.y += dy;
                    BpAudio.sfx("rotate");
                    saveRun();
                    return;
                }
            }
            BpAudio.sfx("error");
            flashBanner("돌릴 자리가 없습니다. 끌어서 든 채로 돌려 보세요.", 1.8);
        }

        function onWheel(e) {
            if (!drag && !rotTarget()) return;
            e.preventDefault();
            if (e.timeStamp - wheelAt < 180) return;
            wheelAt = e.timeStamp;
            rotateActive();
        }
        let wheelAt = -1e9;

        // 마우스 이벤트 핸들링
        function onMouseDown(e) {
            BpAudio.sync();
            const p = toLogical(e);
            mouse.x = p.x; mouse.y = p.y; mouse.down = true;

            if (e.button === 2) {
                e.preventDefault();
                rotateActive();
                return;
            }
            if (e.button !== 0) return;
            if (drag) cancelDrag(); // 이전 끌기가 끝나지 않았으면 제자리에 돌려놓음
            const rh = rotHandle();
            if (rh && Math.hypot(p.x - rh.x, p.y - rh.y) <= rh.r + 2) { rotateActive(); return; }

            // 도감 & 조합 사전 팝업 클릭 처리
            if (showCodexModal) {
                const pop = { x: 64, y: 54, w: W - 128, h: H - 92 };
                if (!ptIn(p.x, p.y, pop) || ptIn(p.x, p.y, { x: pop.x + pop.w - 74, y: pop.y + 10, w: 62, h: 28 })) {
                    showCodexModal = false; BpAudio.sfx("lock"); return;
                }
                for (let t = 0; t < 4; t++) {
                    if (ptIn(p.x, p.y, { x: pop.x + 16 + t * 142, y: pop.y + 10, w: 134, h: 28 })) {
                        codexTab = t; BpAudio.sfx("page"); return;
                    }
                }
                return;
            }

            // 볼륨 조절 팝업 클릭 처리
            if (showVolModal) {
                const pop = { x: W / 2 - 150, y: H / 2 - 90, w: 300, h: 180 };
                if (!ptIn(p.x, p.y, pop)) { showVolModal = false; return; }
                const bgmBar = { x: pop.x + 96, y: pop.y + 56, w: 170, h: 22 };
                const sfxBar = { x: pop.x + 96, y: pop.y + 100, w: 170, h: 22 };
                if (ptIn(p.x, p.y, bgmBar)) { BpAudio.setVol("bgmVol", (p.x - bgmBar.x) / bgmBar.w); BpAudio.sfx("lock"); return; }
                if (ptIn(p.x, p.y, sfxBar)) { BpAudio.setVol("sfxVol", (p.x - sfxBar.x) / sfxBar.w); BpAudio.sfx("buy"); return; }
                if (ptIn(p.x, p.y, { x: pop.x + 100, y: pop.y + 138, w: 100, h: 28 })) { showVolModal = false; return; }
                return;
            }

            // 상단 공통 버튼 (도감 K · 음량 조절)
            if (ptIn(p.x, p.y, { x: 792, y: 12, w: 76, h: 26 })) {
                showCodexModal = !showCodexModal;
                showVolModal = false;
                BpAudio.sfx("page");
                return;
            }
            if (ptIn(p.x, p.y, { x: 874, y: 12, w: 66, h: 26 })) {
                showVolModal = !showVolModal;
                showCodexModal = false;
                BpAudio.sfx("lock");
                return;
            }

            if (duelClick(p)) return;

            // 1) 직업 선택 화면 (4직업 카드 + 모드 단추)
            if (S.phase === "select") {
                const mi = MODES.findIndex((m, i) => ptIn(p.x, p.y, modeRect(i)));
                if (mi >= 0) {
                    BpAudio.sfx("lock");
                    const m = MODES[mi][0];
                    if (m === "duel") openLobby("duel");
                    else if (m === "online" && (mode === "online" || !myNick())) openLobby("online"); // 처음이거나 한 번 더 누르면 닉네임 창
                    else mode = m;
                    return;
                }
                CLASSES.forEach((cls, idx) => {
                    const card = { x: 34 + idx * 228, y: 150, w: 214, h: 382 };
                    if (ptIn(p.x, p.y, card)) {
                        BpAudio.sfx("buy");
                        initNewRun(cls.id);
                    }
                });
                return;
            }

            // 1-B) 5라운드 서브클래스 전직 유물 선택 화면
            if (S.phase === "relic") {
                const cls = CLASSES.find((c) => c.id === S.classId) || CLASSES[0];
                (cls.relics || []).forEach((rid, idx) => {
                    const card = { x: W / 2 - 284 + idx * 304, y: 156, w: 264, h: 320 };
                    if (ptIn(p.x, p.y, card)) {
                        const ni = { uid: S.nextUid++, itemId: rid, x: 0, y: 0, rot: 0, inGrid: true };
                        let placed = false;
                        for (let y = 0; y < GH && !placed; y++) {
                            for (let x = 0; x < GW && !placed; x++) {
                                const chk = checkPlacement(rid, 0, x, y, S.bags, S.items, ni.uid);
                                if (chk.ok && !chk.swapItem) { ni.x = x; ni.y = y; placed = true; }
                            }
                        }
                        if (!placed) assignStoragePos(ni);
                        S.items.push(ni);
                        S.relicChosen = true;
                        S.phase = "shop";
                        unlockCodex([rid]);
                        BpAudio.sfx("craft_done");
                        flashBanner(`👑 전직 유물 [${ITEMS[rid].name}] 획득! ${placed ? "배낭에 배치되었습니다." : "빈칸이 없어 임시 보관함에 두었습니다."}`, 3.0);
                        saveRun();
                    }
                });
                return;
            }

            // 2) 게임오버 / 우승 화면
            if (S.phase === "gameover") {
                if (rankState !== "sent" && ptIn(p.x, p.y, RANK_BTN)) { submitRank(); return; }
                if (S.wins >= 10 && S.targetWins === 10 && S.lives > 0 && ptIn(p.x, p.y, { x: W / 2 - 210, y: 454, w: 196, h: 44 })) {
                    S.targetWins = 15;
                    S.phase = "shop";
                    craftAdjacent();
                    S.round++;
                    S.rerollsThisRound = 0; S.anvilUsed = false; undoStack = []; battle = null;
            shopNpcIdx = (S.round - 1) % SHOP_NPCS.length;
            shopNpcLine = SHOP_NPCS[shopNpcIdx].idle[0];
            shopNpcTimer = 0;
                    S.gold += 12;
                    refreshShop(S, true);
                    if (S.online) Ghost.find(S.round, S.wins);
                    updateScoreUI();
                    BpAudio.playBgm("shop_bgm");
                    saveRun();
                    return;
                }
                if (ptIn(p.x, p.y, { x: W / 2 + (S.wins >= 10 && S.targetWins === 10 && S.lives > 0 ? 14 : -98), y: 454, w: 196, h: 44 })) {
                    BpAudio.sfx("buy");
                    S.phase = "select";
                    BpAudio.playBgm("title_bgm");
                }
                return;
            }

            // 3) 전투 중 / 전투 결과 화면
            if (S.phase === "battle" || S.phase === "result") {
                if (ptIn(p.x, p.y, PEEK_BTN)) { peek = !peek; hoverItem = null; BpAudio.sfx("page"); return; }
                // 배속 버튼
                for (let i = 0; i < 3; i++) {
                    if (ptIn(p.x, p.y, { x: 642 + i * 44, y: 52, w: 40, h: 26 })) {
                        S.speedIdx = i; BpAudio.sfx("lock"); return;
                    }
                }
                // 전술 개입 버튼
                if (S.phase === "battle" && battle && !battle.done && !battle.player.tacticUsed) {
                    if (ptIn(p.x, p.y, { x: 786, y: 50, w: 146, h: 30 })) {
                        if (!battle.duel && performance.now() - battle.born > 500 && useTactic(battle.player, battle.enemy, battle.events)) BpAudio.sfx("tactic"); // 결투 시작을 두 번 눌러도 전술이 바로 써지지 않게
                        return;
                    }
                }
                // 다음 라운드 버튼
                if (S.phase === "result" && ptIn(p.x, p.y, { x: 754, y: 360, w: 168, h: 40 })) {
                    BpAudio.sfx("buy");
                    proceedNextRound();
                    return;
                }
                return;
            }

            // 4) 상점 & 정비 페이즈
            if (S.phase === "shop") {
                // 상단 보조 버튼: 되돌리기(Z), 가방 모드(Tab), 보관함 비우기, 결투 시작!
                if (ptIn(p.x, p.y, { x: 32, y: 54, w: 92, h: 30 })) { popUndo(); return; }
                if (ptIn(p.x, p.y, { x: 130, y: 54, w: 112, h: 30 })) { bagOnlyMode = !bagOnlyMode; BpAudio.sfx("lock"); return; }
                if (ptIn(p.x, p.y, { x: 248, y: 54, w: 96, h: 30 })) {
                    evacuateAll();
                    return;
                }
                if (ptIn(p.x, p.y, { x: 350, y: 54, w: 92, h: 30 })) {
                    autoPackTray();
                    return;
                }
                if (ptIn(p.x, p.y, { x: 766, y: 48, w: 166, h: 38 })) {
                    beginBattle();
                    return;
                }

                // 상점 새로고침 버튼
                if (ptIn(p.x, p.y, { x: SHOP_X + 12, y: 204 + SHOP_Y, w: 130, h: 36 })) {
                    if (refreshShop(S, false)) {
                        undoStack = []; // 새로 본 상점은 되돌릴 수 없음
                        shopNpcLine = ["새 물건 가져왔어요!", "이번 진열은 어때요?", "좋은 게 떴을지도?"][Math.floor(Math.random() * 3)];
                        shopNpcTimer = 0;
                    }
                    saveRun();
                    return;
                }

                // 희망 태그 선택 단추 (6종)
                const focusTags = ["weapon", "armor", "alchemy", "nature", "fire", "magic"];
                focusTags.forEach((tg, i) => {
                    const bx = SHOP_X + 12 + i * 50, by = SHOP_Y + 266;
                    if (ptIn(p.x, p.y, { x: bx, y: by, w: 46, h: 32 })) {
                        S.focusTag = S.focusTag === tg ? null : tg;
                        BpAudio.sfx("lock");
                        flashBanner(S.focusTag ? `희망 태그 [${TAG_INFO[tg].name}] 집중! 새로고침 시 최소 1개 등장 보장` : "희망 태그 집중을 해제했습니다.", 1.8);
                        saveRun();
                    }
                });

                // 상점 진열대 5칸 (잠금 단추 또는 드래그 구매)
                for (let i = 0; i < 5; i++) {
                    const sl = S.shop[i];
                    if (!sl || sl.sold) continue;
                    const sr = getShopSlotRect(i);
                    const lockBtn = { x: sr.x + sr.w - 26, y: sr.y + 4, w: 22, h: 22 };
                    if (ptIn(p.x, p.y, lockBtn)) {
                        sl.locked = !sl.locked;
                        BpAudio.sfx("lock");
                        saveRun();
                        return;
                    }
                    if (ptIn(p.x, p.y, sr)) {
                        if (S.gold < sl.price) {
                            BpAudio.sfx("error");
                            flashBanner("골드가 부족합니다!", 1.4);
                            return;
                        }
                        drag = { kind: "shop", shopIdx: i, itemId: sl.itemId, price: sl.price, rot: 0 };
                        BpAudio.sfx("pickup");
                        return;
                    }
                }

                // 메인 격자 위 아이템/가방 집기
                if (p.x >= GX && p.x < GX + GW * CELL && p.y >= GY && p.y < GY + GH * CELL) {
                    const gx = Math.floor((p.x - GX) / CELL), gy = Math.floor((p.y - GY) / CELL);
                    const hit = pickAtGrid(gx, gy);
                    if (hit) {
                        pushUndo();
                        if (hit.kind === "item") {
                            const it = hit.obj;
                            drag = { kind: "item", obj: it, itemId: it.itemId, rot: it.rot, orig: { inGrid: true, x: it.x, y: it.y, rot: it.rot } };
                            it.inGrid = false;
                        } else {
                            const bg = hit.obj;
                            if (S.bags.length <= 1) {
                                undoStack.pop();
                                BpAudio.sfx("error");
                                flashBanner("마지막 남은 가방은 치울 수 없습니다.", 1.5);
                                return;
                            }
                            const bsh = getRotShape(bg.itemId, bg.rot);
                            const inBag = (x, y) => bsh.cells.some(([dx, dy]) => bg.x + dx === x && bg.y + dy === y);
                            const riders = S.items.filter((it) => it.inGrid && getRotShape(it.itemId, it.rot).cells.every(([dx, dy]) => inBag(it.x + dx, it.y + dy)));
                            S.bags = S.bags.filter((b) => b.uid !== bg.uid);
                            drag = { kind: "bag", obj: bg, itemId: bg.itemId, rot: bg.rot, riders, orig: { x: bg.x, y: bg.y, rot: bg.rot } };
                        }
                        BpAudio.sfx("pickup");
                        return;
                    }
                }

                // 하단 임시 보관함에서 집기
                if (ptIn(p.x, p.y, { x: TRAY_X, y: TRAY_Y, w: TRAY_W, h: TRAY_H })) {
                    const it = pickAtTray(p.x, p.y);
                    if (it) {
                        pushUndo();
                        const def = ITEMS[it.itemId];
                        if (def.isBag) {
                            S.items = S.items.filter((x) => x.uid !== it.uid);
                            drag = { kind: "bag", obj: it, itemId: it.itemId, rot: it.rot, fromTray: true };
                        } else {
                            drag = { kind: "item", obj: it, itemId: it.itemId, rot: it.rot, orig: { inGrid: false, sx: it.sx, sy: it.sy, rot: it.rot } };
                        }
                        BpAudio.sfx("pickup");
                        return;
                    }
                }
            }
        }

        function onMouseMove(e) {
            const p = toLogical(e);
            mouse.x = p.x; mouse.y = p.y;

            hoverItem = null;
            if (drag) {
                hoverItem = { itemId: drag.itemId, rot: drag.rot };
                return;
            }
            if (S.phase === "shop") {
                for (let i = 0; i < 5; i++) {
                    const sl = S.shop[i];
                    if (sl && !sl.sold && ptIn(p.x, p.y, getShopSlotRect(i))) {
                        hoverItem = { itemId: sl.itemId, price: sl.price, sale: sl.sale };
                        return;
                    }
                }
                if (p.x >= GX && p.x < GX + GW * CELL && p.y >= GY && p.y < GY + GH * CELL) {
                    const gx = Math.floor((p.x - GX) / CELL), gy = Math.floor((p.y - GY) / CELL);
                    const hit = pickAtGrid(gx, gy);
                    if (hit) { hoverItem = { itemId: hit.obj.itemId, inst: hit.obj }; return; }
                }
                const tr = pickAtTray(p.x, p.y);
                if (tr) hoverItem = { itemId: tr.itemId, inst: tr };
            } else if ((S.phase === "battle" || S.phase === "result") && battle) {
                const mx = Math.floor((p.x - (SHOP_X + SHOP_W / 2 - 54)) / 12), my = Math.floor((p.y - (SHOP_Y + 221)) / 12); // 적 배낭 작은 격자
                if (S.phase === "battle" && mx >= 0 && my >= 0 && mx < GW && my < GH) {
                    const u = battle.enemy.items.find((o) => getRotShape(o.itemId, o.rot).cells.some(([a, b]) => o.x + a === mx && o.y + b === my));
                    if (u) hoverItem = { itemId: u.itemId };
                    return;
                }
                if (p.x >= GX && p.x < GX + GW * CELL && p.y >= GY && p.y < GY + GH * CELL) {
                    const gx = Math.floor((p.x - GX) / CELL), gy = Math.floor((p.y - GY) / CELL);
                    const hit = withPeek(() => pickAtGrid(gx, gy));
                    if (hit) hoverItem = peeking() ? { itemId: hit.obj.itemId } : { itemId: hit.obj.itemId, inst: hit.obj };
                }
            }
        }

        function getDragGridAnchor(dr = drag) {
            if (!dr) return null;
            const sh = getRotShape(dr.itemId, dr.rot);
            const gx = Math.round((mouse.x - GX) / CELL - sh.w / 2);
            const gy = Math.round((mouse.y - GY) / CELL - sh.h / 2);
            return { gx, gy, sh };
        }

        function onMouseUp(e) {
            if (e.button !== 0) return;
            mouse.down = false;
            if (!drag) return;
            const d = drag;
            drag = null;
            const def = ITEMS[d.itemId];

            // 1) 판매 상자에 드롭
            if (d.kind !== "shop" && ptIn(mouse.x, mouse.y, SELL_BOX)) {
                const refund = Math.max(1, Math.floor(def.cost / 2));
                if (d.kind === "item") {
                    S.items = S.items.filter((x) => x.uid !== d.obj.uid);
                } else if (d.kind === "bag") {
                    evacuateUnsupportedItems();
                }
                S.gold += refund;
                BpAudio.sfx("sell");
                shopNpcLine = `고마워요! ${refund}G 드릴게요~`;
                shopNpcTimer = 0;
                flashBanner(`[${def.name}] 판매 완료 (+${refund}G)`, 1.5);
                saveRun();
                return;
            }

            // 2) 제련 모루에 드롭
            if (d.kind === "item" && ptIn(mouse.x, mouse.y, ANVIL_BOX)) {
                if (!transmuteItem(d.obj)) {
                    // 실패 시 원위치 복원
                    if (d.orig && d.orig.inGrid) { d.obj.inGrid = true; d.obj.x = d.orig.x; d.obj.y = d.orig.y; d.obj.rot = d.orig.rot; }
                    else assignStoragePos(d.obj);
                }
                return;
            }

            // 3) 격자 위 배치 시도
            const anc = getDragGridAnchor(d); // 위에서 drag 를 비웠으므로 d 를 넘겨야 함
            const overGrid = mouse.x >= GX - 18 && mouse.x <= GX + GW * CELL + 18 && mouse.y >= GY - 18 && mouse.y <= GY + GH * CELL + 18;
            if (overGrid && anc) {
                const chk = checkPlacement(d.itemId, d.rot, anc.gx, anc.gy, S.bags, S.items, d.obj ? d.obj.uid : -1);
                if (chk.ok) {
                    if (d.kind === "shop") {
                        pushUndo();
                        const sl = S.shop[d.shopIdx];
                        S.gold -= sl.price;
                        sl.sold = true;
                        if (def.isBag) {
                            S.bags.push({ uid: S.nextUid++, itemId: d.itemId, x: anc.gx, y: anc.gy, rot: d.rot, inGrid: true });
                        } else {
                            if (chk.swapItem) assignStoragePos(chk.swapItem);
                            const ni = { uid: S.nextUid++, itemId: d.itemId, x: anc.gx, y: anc.gy, rot: d.rot, inGrid: true };
                            S.items.push(ni);
                            onItemPlacedFeedback(ni);
                        }
                        unlockCodex([d.itemId]);
                        BpAudio.sfx("buy");
                        saveRun();
                        return;
                    }
                    if (d.kind === "bag") {
                        // 회전하지 않았다면 가방 위 아이템도 같은 거리만큼 이동
                        if (d.riders && d.orig && d.rot === d.orig.rot) {
                            const mx = anc.gx - d.orig.x, my = anc.gy - d.orig.y;
                            for (const it of d.riders) { it.x += mx; it.y += my; }
                        } else if (d.riders) {
                            for (const it of d.riders) assignStoragePos(it);
                        }
                        d.obj.x = anc.gx; d.obj.y = anc.gy; d.obj.rot = d.rot; d.obj.inGrid = true;
                        S.bags.push(d.obj);
                        evacuateUnsupportedItems();
                        evacuateOverlaps(d.riders || []);
                        BpAudio.sfx("place");
                        saveRun();
                        return;
                    }
                    if (d.kind === "item") {
                        if (chk.swapItem) assignStoragePos(chk.swapItem);
                        d.obj.x = anc.gx; d.obj.y = anc.gy; d.obj.rot = d.rot; d.obj.inGrid = true;
                        BpAudio.sfx("place");
                        onItemPlacedFeedback(d.obj);
                        saveRun();
                        return;
                    }
                }
            }

            // 4) 하단 임시 보관함에 드롭 (상점 구매 후 보관함에 놓기도 허용!)
            if (ptIn(mouse.x, mouse.y, { x: TRAY_X - 10, y: TRAY_Y - 10, w: TRAY_W + 20, h: TRAY_H + 20 })) {
                if (d.kind === "shop") {
                    pushUndo();
                    const sl = S.shop[d.shopIdx];
                    S.gold -= sl.price;
                    sl.sold = true;
                    const ni = { uid: S.nextUid++, itemId: d.itemId, x: 0, y: 0, rot: d.rot, inGrid: false };
                    assignStoragePos(ni);
                    ni.sx = Math.max(TRAY_X + 26, Math.min(TRAY_X + TRAY_W - 26, mouse.x));
                    ni.sy = Math.max(TRAY_Y + 34, Math.min(TRAY_Y + TRAY_H - 24, mouse.y));
                    S.items.push(ni);
                    unlockCodex([d.itemId]);
                    BpAudio.sfx("buy");
                    saveRun();
                    return;
                }
                if (d.kind === "item") {
                    d.obj.inGrid = false;
                    d.obj.rot = d.rot;
                    d.obj.sx = Math.max(TRAY_X + 26, Math.min(TRAY_X + TRAY_W - 26, mouse.x));
                    d.obj.sy = Math.max(TRAY_Y + 34, Math.min(TRAY_Y + TRAY_H - 24, mouse.y));
                    BpAudio.sfx("place");
                    saveRun();
                    return;
                }
                if (d.kind === "bag") {
                    evacuateUnsupportedItems();
                    const bi = { uid: d.obj.uid, itemId: d.itemId, x: 0, y: 0, rot: d.rot, inGrid: false };
                    assignStoragePos(bi);
                    S.items.push(bi);
                    BpAudio.sfx("place");
                    saveRun();
                    return;
                }
            }

            // 5) 유효하지 않은 곳에 놓으면 원위치 복귀 (구매 취소)
            if (d.kind === "shop") {
                BpAudio.sfx("undo");
            } else if (d.kind === "bag") {
                if (d.orig) { d.obj.x = d.orig.x; d.obj.y = d.orig.y; d.obj.rot = d.orig.rot; S.bags.push(d.obj); }
                else { assignStoragePos(d.obj); S.items.push(d.obj); }
                BpAudio.sfx("error");
            } else if (d.kind === "item") {
                if (d.orig && d.orig.inGrid) { d.obj.inGrid = true; d.obj.x = d.orig.x; d.obj.y = d.orig.y; d.obj.rot = d.orig.rot; }
                else assignStoragePos(d.obj);
                BpAudio.sfx("error");
            }
        }

        function onItemPlacedFeedback(inst) {
            const im = buildItemMap(S.items);
            const st = evalStars(inst, im);
            const pairs = findCraftPairs(S.items);
            if (pairs.some((p) => p.a.uid === inst.uid || p.b.uid === inst.uid)) {
                BpAudio.sfx("craft_link");
            } else if (st.count > 0) {
                BpAudio.sfx("star_on");
            }
        }

        canvas.addEventListener("mousedown", onMouseDown);
        canvas.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
        canvas.addEventListener("contextmenu", (e) => e.preventDefault());
        canvas.addEventListener("wheel", onWheel, { passive: false });

        // 키보드 단축키 (Esc, F2, M 절대 침범 안 함)
        function onKey(e) {
            if (lobbyEl) return;
            if (e.key === "__duel") { if (D) BpAudio.sfx("error"); else openLobby("duel"); return; }
            const k = e.key;
            if (k === "k" || k === "K") { e.preventDefault(); showCodexModal = !showCodexModal; showVolModal = false; BpAudio.sfx("page"); }
            else if (showCodexModal || showVolModal) { if (k === " " || k === "Tab") e.preventDefault(); return; } // 창 뒤에서 게임이 움직이지 않게
            else if (k === "r" || k === "R") { e.preventDefault(); rotateActive(); }
            else if (k === "z" || k === "Z") { e.preventDefault(); popUndo(); }
            else if (k === "q" || k === "Q") { if (S.phase === "shop" && !drag) { e.preventDefault(); autoPackTray(); } }
            else if (k === "__evac") { if (S.phase === "shop" && !drag) evacuateAll(); }
            else if (k === "Tab") { if (S.phase === "shop") { e.preventDefault(); bagOnlyMode = !bagOnlyMode; BpAudio.sfx("lock"); } }
            else if (k === "d" || k === "D") { if (S.phase === "shop" && !drag) { e.preventDefault(); if (refreshShop(S, false)) undoStack = []; saveRun(); } }
            else if (k === " ") {
                e.preventDefault();
                if (S.phase === "shop" && !drag) beginBattle();
                else if (S.phase === "battle" && battle && !battle.done) {
                    if (!battle.duel && performance.now() - battle.born > 500 && useTactic(battle.player, battle.enemy, battle.events)) BpAudio.sfx("tactic"); // 결투 시작을 두 번 눌러도 전술이 바로 써지지 않게
                } else if (S.phase === "result") proceedNextRound();
            } else if (k === "1" || k === "2" || k === "3") {
                if (S.phase === "battle" || S.phase === "result") { S.speedIdx = Number(k) - 1; BpAudio.sfx("lock"); }
            }
        }

        // ----------------------------------------------------------------
        // 9. 렌더링 파이프라인 (Canvas 2D)
        // ----------------------------------------------------------------
        function rrect(x, y, w, h, r, fill, stroke, lw = 1.5) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.arcTo(x + w, y, x + w, y + h, r);
            ctx.arcTo(x + w, y + h, x, y + h, r);
            ctx.arcTo(x, y + h, x, y, r);
            ctx.arcTo(x, y, x + w, y, r);
            ctx.closePath();
            if (fill) { ctx.fillStyle = fill; ctx.fill(); }
            if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
        }

        // 9조각 늘이기: 모서리 장식은 그대로 두고 가운데만 늘림 (hollow = 테두리만)
        // 한 번 그린 크기는 화면 해상도(2배) 그대로 기억해 두고 다시 씀
        const BAKED = {};
        function bake(id, x, y, w, h, paint) {
            let c = BAKED[id];
            if (!c) {
                c = BAKED[id] = document.createElement("canvas");
                c.width = Math.max(1, Math.round(w * 2)); c.height = Math.max(1, Math.round(h * 2));
                const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.scale(2, 2);
                paint(g);
            }
            ctx.drawImage(c, x, y, w, h);
        }
        function nine(key, x, y, w, h, sc, dc, hollow) {
            if (!ready("ui_" + key)) return false;
            bake(`${key}|${w}|${h}|${dc}|${hollow ? 1 : 0}`, x, y, w, h, (g) => paintNine(g, key, 0, 0, w, h, sc, dc, hollow));
            return true;
        }
        function paintNine(g, key, x, y, w, h, sc, dc, hollow) {
            const im = IMG["ui_" + key];
            const iw = im.naturalWidth, ih = im.naturalHeight;
            dc = Math.min(dc, w / 2, h / 2);
            const sx = [0, sc, iw - sc], sw = [sc, iw - sc * 2, sc], sy = [0, sc, ih - sc], sh = [sc, ih - sc * 2, sc];
            const dx = [x, x + dc, x + w - dc], dw = [dc, w - dc * 2, dc], dy = [y, y + dc, y + h - dc], dh = [dc, h - dc * 2, dc];
            for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
                if ((hollow && r === 1 && c === 1) || dw[c] <= 0 || dh[r] <= 0) continue;
                g.drawImage(im, sx[c], sy[r], sw[c], sh[r], dx[c], dy[r], dw[c], dh[r]);
            }
        }
        function panel(x, y, w, h, key = "panel", dc = 22) {
            ctx.fillStyle = "#00000066"; ctx.fillRect(x + 3, y + 4, w, h);
            if (!nine(key, x, y, w, h, key === "plaque" ? 40 : 46, dc)) rrect(x, y, w, h, 10, key === "parch" ? "#d8bd88" : "#33231a", "#a87a3a", 2);
        }
        const BTN_COL = { gold: "#d99b26", red: "#8a2030", green: "#2f6a3c", blue: "#2a4a8a", purple: "#5a2a8a", wood: "#5a3c26", off: "#2c2624" };
        function btn(kind, x, y, w, h) {
            if (!nine("btn_" + kind, x, y, w, h, 20, 9)) rrect(x, y, w, h, 6, BTN_COL[kind], "#c8a050");
            if (kind !== "off" && !drag && ptIn(mouse.x, mouse.y, { x, y, w, h })) {
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = "#ffcf7a30"; ctx.fillRect(x + 3, y + 3, w - 6, h - 6); ctx.restore();
            }
        }
        // 가방 칸: 흰 가죽 그림에 가방 색을 곱해서 만듦
        const LEATHER = {};
        function leather(col) {
            if (LEATHER[col]) return LEATHER[col];
            if (!ready("ui_cell1")) return null;
            const c = document.createElement("canvas"); c.width = c.height = 96;
            const g = c.getContext("2d"); g.drawImage(IMG.ui_cell1, 0, 0, 96, 96);
            g.globalCompositeOperation = "multiply"; g.fillStyle = col; g.fillRect(0, 0, 96, 96);
            g.globalCompositeOperation = "destination-in"; g.drawImage(IMG.ui_cell1, 0, 0, 96, 96);
            return (LEATHER[col] = c);
        }
        function cover(key, x, y, w, h, shade) {
            if (!ready(key)) return false;
            const im = IMG[key], k = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / k, sh = h / k;
            bake(`${key}|${w}|${h}|${shade || ""}`, x, y, w, h, (g) => {
                g.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, 0, 0, w, h);
                if (shade) { g.fillStyle = shade; g.fillRect(0, 0, w, h); }
            });
            return true;
        }
        const GLOWS = {};
        function glow(x, y, r, col, a) {
            let c = GLOWS[col];
            if (!c) {
                c = GLOWS[col] = document.createElement("canvas"); c.width = c.height = 64;
                const k = c.getContext("2d"), g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
                g.addColorStop(0, col); g.addColorStop(1, "#00000000"); k.fillStyle = g; k.fillRect(0, 0, 64, 64);
            }
            const q = ctx.imageSmoothingQuality;
            ctx.save(); ctx.imageSmoothingQuality = "low"; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a;
            ctx.drawImage(c, x - r, y - r, r * 2, r * 2); ctx.restore(); ctx.imageSmoothingQuality = q;
        }
        // 떠다니는 불티 · 반딧불 (시간만으로 위치가 정해짐)
        function motes(x, y, w, h, t, col, n) {
            ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.fillStyle = col;
            for (let i = 0; i < n; i++) {
                const p = (t * (0.04 + (i % 5) * 0.012) + i * 0.137) % 1;
                ctx.globalAlpha = Math.sin(p * Math.PI) * (0.45 + 0.35 * Math.sin(t * 5 + i * 2.1));
                ctx.beginPath(); ctx.arc(x + ((i * 0.618 * w + Math.sin(t * 0.7 + i) * 14) % w + w) % w, y + h * (1 - p), 0.9 + (i % 3) * 0.5, 0, Math.PI * 2); ctx.fill();
            }
            ctx.restore();
        }
        const fighterArt = (k) => (ready(k) ? k : "hero_berserker");
        // 전신 인물: (fx, fy) = 발 위치, size = 그림 한 변
        function person(key, fx, fy, size, flip, o = {}) {
            size *= 1.07; // 모자·귀가 잘리지 않게 그림 둘레에 여유를 둔 만큼 키움
            key = fighterArt(key);
            if (!ready(key)) return;
            ctx.save();
            ctx.globalAlpha = (o.alpha ?? 1) * 0.5; ctx.fillStyle = "#000";
            ctx.beginPath(); ctx.ellipse(fx, fy, size * 0.25, size * 0.045, 0, 0, Math.PI * 2); ctx.fill();
            ctx.globalAlpha = o.alpha ?? 1;
            ctx.translate(fx, fy);
            if (flip) ctx.scale(-1, 1);
            ctx.rotate(o.rot || 0);
            const br = 1 + Math.sin((o.t || 0) * 2.6) * 0.012;
            ctx.scale(2 - br, br);
            ctx.drawImage(IMG[key], -size / 2, -size * 0.965, size, size);
            if (o.hit > 0) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = Math.min(1, o.hit * 3); ctx.drawImage(IMG[key], -size / 2, -size * 0.965, size, size); }
            ctx.restore();
        }
        function bust(key, x, y, sz, edge) {   // 얼굴만 잘라서 액자에 넣기
            rrect(x, y, sz, sz, 6, "#2a1c16", edge, 2);
            if (!ready(key)) return;
            const im = IMG[key], n = im.naturalWidth;
            ctx.save(); rrect(x + 1, y + 1, sz - 2, sz - 2, 5); ctx.clip();
            ctx.drawImage(im, n * 0.24, n * 0.1, n * 0.52, n * 0.52, x, y, sz, sz); ctx.restore();
        }

        // 글자 속 기호를 블렌더 아이콘으로 바꿔 그림
        const ICONS = { "⚔": "swords", "🛡": "shield", "🔥": "flame", "🏆": "trophy", "👑": "crown", "🎒": "bag", "⚒": "anvil", "✨": "spark", "⚡": "bolt", "💢": "power", "🍀": "clover", "🔊": "horn", "📅": "scroll", "↩": "undo", "📥": "down", "🎲": "dice", "🎯": "target", "💰": "money", "☠": "skull", "💀": "skull", "❄": "snow", "🧪": "potion", "🌿": "leaf", "💨": "wind", "♥": "heart", "♡": "heart0", "🪙": "coin", "📖": "book", "🔒": "lock", "🔓": "unlock", "📦": "chest", "💡": "candle", "⏱": "hour", "⚠": "warn", "💔": "heartb", "🌵": "thorn", "💚": "heartg", "📊": "scroll", "✓": "check", "✦": "star4" };
        const ICON_RE = new RegExp(`(${Object.keys(ICONS).join("|")})\uFE0F?`, "u");
        let ink = false; // 양피지 위에서는 밝은 색을 짙은 잉크색으로 바꿈
        const COLS = {};
        function toneCol(col) {
            const key = (ink ? "i" : "w") + col;
            if (COLS[key]) return COLS[key];
            const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(col);
            if (!m) return (COLS[key] = col);
            const hx = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
            let [r, g, b] = [0, 2, 4].map((i) => parseInt(hx.slice(i, i + 2), 16));
            const mx = Math.max(r, g, b), mn = Math.min(r, g, b), lum = (r * 0.3 + g * 0.59 + b * 0.11), sat = mx ? (mx - mn) / mx : 0;
            if (sat < 0.34 && lum > 70) { const q = ink ? lum : Math.min(238, lum + (238 - lum) * 0.45); r = q * 1.06; g = q * 0.98; b = q * 0.82; } // 차가운 회보라 → 따뜻한 상아색
            else if (!ink && lum > 60) { r += (255 - r) * 0.28; g += (250 - g) * 0.28; b += (235 - b) * 0.28; }
            if (ink && lum > 60) {
                const k = (sat < 0.34 ? 44 : 78) / Math.max(1, r * 0.3 + g * 0.59 + b * 0.11);
                r *= k; g *= k; b *= k;
            }
            return (COLS[key] = `rgb(${[r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v)))).join(",")})`);
        }
        const fontOf = (size, bold) => `${bold || size < 12.5 ? "bold " : ""}${size + 0.5}px BpBatang, 'Malgun Gothic', 'Apple SD Gothic Neo', serif`;
        function textW(str) {
            let w = 0;
            for (const p of String(str).split(ICON_RE)) if (p) w += ICONS[p] ? parseFloat(/([\d.]+)px/.exec(ctx.font)[1]) * 1.4 : ctx.measureText(p).width;
            return w;
        }
        function fit(str, x, y, col, size, align, bold, maxW) { // 폭을 넘으면 글자를 줄임
            ctx.font = fontOf(size, bold);
            while (size > 7 && textW(str) > maxW) { size -= 0.5; ctx.font = fontOf(size, bold); }
            txt(str, x, y, col, size, align, bold);
        }
        function txt(str, x, y, col = "#f4eefb", size = 13, align = "left", bold = false) {
            ctx.font = fontOf(size, bold);
            str = String(str);
            if (typeof GameHub !== "undefined" && GameHub.touch) str = str.replace("또는 Space ", "").replace("(1G·D)", "(1G)").replace(/ ?\((Space|Z|Tab|Q|D|K)\)/g, ""); // 폰에는 자판 단축키 표시를 뺌
            ctx.textBaseline = "top";
            ctx.textAlign = "left";
            const dark = /^#(1|2)/.test(col); // 밝은 단추 위의 짙은 글자는 그림자 없음
            const c = toneCol(col);
            const parts = str.split(ICON_RE).filter((p) => p);
            const w = align === "left" ? 0 : textW(str);
            let cx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
            const isz = (size + 0.5) * 1.4;
            for (const p of parts) {
                const k = ICONS[p];
                if (k && ready("ui_i_" + k)) { bake("i" + k + isz, cx, y - isz * 0.17, isz, isz, (g) => g.drawImage(IMG["ui_i_" + k], 0, 0, isz, isz)); cx += isz; continue; }
                if (!ink && !dark) { ctx.fillStyle = "#000000b0"; ctx.fillText(p, cx + 1, y + 1.2); }
                ctx.fillStyle = c;
                ctx.fillText(p, cx, y);
                cx += k ? isz : ctx.measureText(p).width;
            }
        }

        function drawStarShape(cx, cy, r, fill, stroke) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < 10; i++) {
                const a = -Math.PI / 2 + (i * Math.PI) / 5;
                const rad = i % 2 === 0 ? r : r * 0.45;
                const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
                if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.closePath();
            if (fill) { ctx.fillStyle = fill; ctx.fill(); }
            if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
            ctx.restore();
        }

        function drawTopBar() {
            panel(12, 4, W - 24, 42, "plaque", 18);
            txt("🎒 배낭 결투단", 28, 16, "#ffd66b", 16, "left", true);
            if (S.phase !== "select") {
                const cls = CLASSES.find((c) => c.id === S.classId);
                btn("wood", 160, 12, 90, 27);
                txt(cls ? cls.name : "", 206, 18, cls ? cls.col : "#fff", 13, "center", true);

                txt(`R${S.round}${S.dailySeed ? "·일일" : S.online ? "·온라인" : ""}`, 260, 18, "#d7d0e8", 13.5, "left", true);
                if (D) fit(`⚔ 나 ${S.wins} : ${5 - S.lives} ${D.foe}  (5승 먼저)`, 310, 18, "#ffd66b", 13.5, "left", true, 270);
                else {
                txt(`🏆 ${S.wins}/${S.targetWins}승`, S.online ? 352 : 342, 18, "#ffd66b", 13.5, "left", true);
                let hearts = "";
                for (let i = 0; i < 5; i++) hearts += i < S.lives ? "♥" : "♡";
                txt(`목숨 ${hearts}`, 454, 17, "#ff6b81", 13.5, "left", true);
                }
                btn("wood", 592, 11, 102, 29);
                txt(`🪙 ${S.gold} G`, 643, 18, "#ffd66b", 14, "center", true);
            }
            btn(showCodexModal ? "gold" : "blue", 786, 12, 84, 27);
            txt("📖 도감(K)", 828, 18, showCodexModal ? "#1d1a26" : "#f4eefb", 12, "center", true);
            btn(showVolModal ? "gold" : "blue", 873, 12, 62, 27);
            txt("🔊 소리", 904, 18, showVolModal ? "#1d1a26" : "#f4eefb", 12, "center", true);
        }

        function drawSelectScreen() {
            rrect(W / 2 - 300, 52, 600, 56, 10, "#120c0aa0");
            txt("⚔ 출전할 모험가를 선택하세요 ⚔", W / 2, 58, "#ffe6a8", 22, "center", true);
            const mh = D ? -1 : MODES.findIndex((m, i) => ptIn(mouse.x, mouse.y, modeRect(i)));
            txt(D ? "두 사람의 상점에는 같은 물건이 나옵니다 · 5승을 먼저 하면 이깁니다" : mh >= 0 ? MODES[mh][2] : mode === "online" ? `다른 사람의 배낭과 겨룹니다 · 닉네임 ${myNick()} · 사람 상대 ${getRecord().gw}승 ${getRecord().gl}패` : mode === "daily" ? `오늘의 도전 (${todaySeedInfo().label}) · 모두 같은 상점과 상대` : "가방을 넓히고 별(★) 시너지 · 24종 조합식 · 5라운드 전직 유물로 10승에 도전합니다!", W / 2, 90, "#9f97b8", 13, "center");

            if (D && D.st !== "host") { // 친구 대전: 직업 고르기
                const wait = D.st === "pickwait";
                rrect(W / 2 - 300, 111, 600, 31, 6, "#6a1a28e0", "#ffd66b", 1.4);
                fit(wait ? `[${D.foe}] 님이 직업을 고르는 중입니다…` : D.g > 1 ? `⚔ [${D.foe}] 님과 다시 대결 · 직업을 고르세요` : `⚔ [${D.foe}] 님과 친구 대전 · 직업을 고르세요 (⏱ ${secsLeft()}초)`, W / 2, 118, "#fff3d0", 13.5, "center", true, 580);
                if (wait && foeSlow()) { btn("wood", W / 2 - 100, 548, 200, 36); txt("그만 기다리기", W / 2, 558, "#f4eefb", 13, "center", true); }
            } else MODES.forEach(([id, label], i) => {
                const r = modeRect(i), on = mode === id;
                btn(on ? "gold" : id === "duel" || id === "online" ? "blue" : "wood", r.x, r.y, r.w, r.h);
                fit(label, r.x + r.w / 2, r.y + 8, on ? "#1d1a26" : "#f4eefb", 12.5, "center", true, r.w - 14);
            });

            CLASSES.forEach((cls, idx) => {
                const x = 34 + idx * 228, y = 150, w = 214, h = 382;
                const hov = ptIn(mouse.x, mouse.y, { x, y, w, h });
                panel(x, y, w, h);
                if (hov) { rrect(x - 1, y - 1, w + 2, h + 2, 5, null, cls.col, 2.5); glow(x + 72, y + 90, 110, cls.col, 0.35); }
                if (!hov) glow(x + 72, y + 90, 90, cls.col, 0.16);
                person("hero_" + cls.id, x + 74, y + 138 - (hov ? Math.abs(Math.sin(uiT * 5)) * 5 : 0), 134, false, { t: uiT + idx });
                txt(cls.name, x + 163, y + 28, cls.col, 18, "center", true);
                cls.sub.split(" · ").forEach((q, i) => txt(q, x + 163, y + 56 + i * 17, "#e6dcc0", 11.5, "center"));

                // 시작 장비 미리보기 아이콘 (비율 유지 + 카드 안 중앙 정렬)
                const bagImg = getTrimmedIcon(cls.startBag);
                if (bagImg) {
                    const bsc = Math.min(44 / bagImg.lw, 40 / bagImg.lh, 1);
                    const bw = bagImg.lw * bsc, bh = bagImg.lh * bsc;
                    ctx.drawImage(bagImg, x + 24 + (44 - bw) / 2, y + 144 + (40 - bh) / 2, bw, bh);
                }
                cls.startItems.forEach((id, i) => {
                    const ic = getTrimmedIcon(id);
                    if (ic) {
                        const isc = Math.min(46 / ic.lw, 40 / ic.lh, 1);
                        const iw = ic.lw * isc, ih = ic.lh * isc;
                        ctx.drawImage(ic, x + 84 + i * 56 + (46 - iw) / 2, y + 144 + (40 - ih) / 2, iw, ih);
                    }
                });

                wrapText(cls.desc, x + 17, y + 188, w - 32, 15, "#dfd8f0", 11);
                rrect(x + 14, y + 253, w - 28, 56, 5, "#140d0acc", "#8a6430", 1);
                txt(`⚡ ${cls.tactic.name}`, x + 19, y + 256, "#ffd66b", 11.5, "left", true);
                wrapText(cls.tactic.desc, x + 19, y + 274, w - 36, 12, "#cfc6b0", 9.5);

                // 5라운드 유물 미리보기 텍스트
                const rNames = (cls.relics || []).map((rid) => ITEMS[rid] ? ITEMS[rid].name : "").join(" / ");
                fit(`👑 ${rNames}`, x + w / 2, y + 315, "#e8d8b0", 10, "center", true, w - 30);

                btn(hov ? "gold" : "red", x + 24, y + 335, w - 48, 32);
                txt("이 직업으로 출발", x + w / 2, y + 343, hov ? "#1a1624" : "#f4eefb", 12.5, "center", true);
            });
        }

        function drawRelicScreen() {
            ctx.fillStyle = "#100d1acc";
            ctx.fillRect(0, 48, W, H - 48);
            const cls = CLASSES.find((c) => c.id === S.classId) || CLASSES[0];
            txt(`👑 5라운드 전직 유물 선택 (${cls.name})`, W / 2, 86, "#ffd66b", 22, "center", true);
            txt("중후반 빌드의 핵심이 될 전용 전설 유물 1개를 무료로 선택하세요!", W / 2, 118, "#d7d0e8", 13.5, "center");

            (cls.relics || []).forEach((rid, idx) => {
                const def = ITEMS[rid];
                if (!def) return;
                const x = W / 2 - 284 + idx * 304, y = 156, w = 264, h = 320;
                const hov = ptIn(mouse.x, mouse.y, { x, y, w, h });
                panel(x, y, w, h);
                if (hov) rrect(x - 1, y - 1, w + 2, h + 2, 5, null, "#ffd66b", 2.6);
                glow(x + w / 2, y + 110, 90, "#ffc84a", 0.3 + Math.sin(uiT * 2.4) * 0.08);
                txt(def.name, x + w / 2, y + 20, "#ffd66b", 18, "center", true);
                txt(`크기 ${def.cells.length}칸 · 전설 유물`, x + w / 2, y + 46, "#c58aff", 12, "center");

                const ic = getCachedIcon(rid, 0);
                if (ic) {
                    const sc = Math.min(72 / ic.lw, 72 / ic.lh, 1.2);
                    ctx.drawImage(ic, x + (w - ic.lw * sc) / 2, y + 74 + (72 - ic.lh * sc) / 2, ic.lw * sc, ic.lh * sc);
                }
                wrapText(def.synergyDesc || "", x + 18, y + 162, w - 36, 17, "#7fe39b", 12);
                wrapText(def.desc, x + 18, y + 216, w - 36, 16, "#dfd8f0", 11.5);

                btn(hov ? "gold" : "purple", x + 36, y + 272, w - 72, 32);
                txt("이 유물 선택하기", x + w / 2, y + 281, hov ? "#1a1624" : "#fff", 13, "center", true);
            });
        }

        function wrapText(str, x, y, maxW, lineH, col, size) {
            ctx.font = fontOf(size, false);
            const words = str.split(" ");
            let line = "", cy = y;
            for (const w of words) {
                const test = line ? line + " " + w : w;
                if (ctx.measureText(test).width > maxW && line) {
                    txt(line, x, cy, col, size, "left", false);
                    line = w; cy += lineH;
                } else line = test;
            }
            if (line) txt(line, x, cy, col, size, "left", false);
            return cy + lineH;
        }

        function drawBackpackGrid(nowSec) {
            // 액션 툴바 (상점 모드)
            if (S.phase === "shop") {
                const bUndo = { x: 32, y: 54, w: 92, h: 30 };
                btn(undoStack.length ? "wood" : "off", bUndo.x, bUndo.y, bUndo.w, bUndo.h);
                txt("↩ 되돌리기(Z)", bUndo.x + 46, bUndo.y + 8, undoStack.length ? "#f4eefb" : "#706887", 10.5, "center", true);

                const bBag = { x: 130, y: 54, w: 112, h: 30 };
                btn(bagOnlyMode ? "gold" : "wood", bBag.x, bBag.y, bBag.w, bBag.h);
                txt("🎒 가방이동(Tab)", bBag.x + 56, bBag.y + 8, bagOnlyMode ? "#1d1a26" : "#f4eefb", 11, "center", true);

                const bClear = { x: 248, y: 54, w: 96, h: 30 };
                btn("wood", bClear.x, bClear.y, bClear.w, bClear.h);
                txt("📥 꺼내기", bClear.x + 48, bClear.y + 8, "#d5cde8", 12, "center");

                const bAuto = { x: 350, y: 54, w: 92, h: 30 };
                btn("green", bAuto.x, bAuto.y, bAuto.w, bAuto.h);
                txt("✨ 자동배치(Q)", bAuto.x + 46, bAuto.y + 8, "#c8ffd8", 10.5, "center", true);
            } else {
                fit(peeking() ? `🎒 ${battle.enemy.name} 의 배낭` : "🎒 내 결투 배낭 (발동하면 반짝입니다)", GX, 58, peeking() ? "#ffb0a0" : "#cbc2e3", 13, "left", true, 256);
                if (battle && (S.phase === "battle" || S.phase === "result")) { btn(peek ? "gold" : "blue", PEEK_BTN.x, PEEK_BTN.y, PEEK_BTN.w, PEEK_BTN.h); txt(peek ? "내 배낭 보기" : "상대 배낭 보기", PEEK_BTN.x + 57, PEEK_BTN.y + 7, peek ? "#1d1a26" : "#f4eefb", 11.5, "center", true); }
            }

            // 격자 배경 틀 (안쪽 그림자 + 상단 은은한 하이라이트)
            panel(GX - 13, GY - 13, GW * CELL + 26, GH * CELL + 26, "panel", 24);
            ctx.fillStyle = "#0c0807"; ctx.fillRect(GX - 1, GY - 1, GW * CELL + 2, GH * CELL + 2);

            const bagMap = buildBagMap(S.bags);
            for (let y = 0; y < GH; y++) {
                for (let x = 0; x < GW; x++) {
                    const px = GX + x * CELL, py = GY + y * CELL;
                    const bg = bagMap[y][x];
                    if (bg) {
                        const bd = ITEMS[bg.itemId];
                        const lt = leather(bd.bagEdge);
                        if (lt) { ctx.drawImage(lt, px, py, CELL, CELL); ctx.fillStyle = "#1a0e0840"; ctx.fillRect(px + 4, py + 4, CELL - 8, CELL - 8); continue; }
                        rrect(px + 1, py + 1, CELL - 2, CELL - 2, 5, bd.bagCol, bd.bagEdge, 1.5);
                        // 가죽 스티치 점선 또는 마나 도관 룬
                        if (bd.bagBonus && bd.bagBonus.conduit) {
                            ctx.strokeStyle = "#7fe3ff44"; ctx.lineWidth = 1;
                            ctx.strokeRect(px + 5, py + 5, CELL - 10, CELL - 10);
                        } else {
                            ctx.fillStyle = "#ffffff18";
                            ctx.fillRect(px + 4, py + 4, CELL - 8, 1);
                        }
                    } else if (ready("ui_cell0")) {
                        bake("cell0", px, py, CELL, CELL, (g) => g.drawImage(IMG.ui_cell0, 0, 0, CELL, CELL));
                    } else {
                        ctx.strokeStyle = "#2b263b";
                        ctx.lineWidth = 1;
                        ctx.strokeRect(px + 2, py + 2, CELL - 4, CELL - 4);
                    }
                }
            }

            // 배치된 아이템 그리기
            const placed = S.items.filter((it) => it.inGrid);
            const combatUnits = battle ? (peeking() ? battle.enemy : battle.player).items : null;
            for (const it of placed) {
                const def = ITEMS[it.itemId];
                const sh = getRotShape(it.itemId, it.rot);
                const rar = RARITY[def.rarity];
                const cu = combatUnits ? combatUnits.find((u) => u.uid === it.uid) : null;

                // 아이템 점유 칸 바탕
                for (const [dx, dy] of sh.cells) {
                    const px = GX + (it.x + dx) * CELL, py = GY + (it.y + dy) * CELL;
                    ctx.fillStyle = bagOnlyMode ? "#26223566" : rar.bg + "70";
                    ctx.fillRect(px + 2, py + 2, CELL - 4, CELL - 4);
                    ctx.strokeStyle = bagOnlyMode ? "#554d6e55" : rar.edge;
                    ctx.lineWidth = 1.4;
                    ctx.strokeRect(px + 2.5, py + 2.5, CELL - 5, CELL - 5);
                }

                // 전투 중 쿨타임 차오름 게이지
                if (cu && cu.cd > 0) {
                    const prog = Math.min(1, cu.timer / cu.cd);
                    const bx = GX + it.x * CELL + 3, by = GY + (it.y + sh.h) * CELL - 6;
                    const bw = sh.w * CELL - 6;
                    ctx.fillStyle = "#00000088";
                    ctx.fillRect(bx, by, bw, 4);
                    ctx.fillStyle = rar.col;
                    ctx.fillRect(bx, by, bw * prog, 4);
                }

                // 아이콘 이미지
                const ic = getCachedIcon(it.itemId, it.rot);
                if (ic) {
                    ctx.save();
                    if (bagOnlyMode) ctx.globalAlpha = 0.32;
                    const bounce = cu && cu.flash > 0 ? Math.sin(cu.flash * 18) * 3 : 0;
                    ctx.drawImage(ic, GX + it.x * CELL, GY + it.y * CELL - Math.abs(bounce), ic.lw, ic.lh);
                    if (cu && cu.flash > 0) {
                        ctx.fillStyle = "#ffffff44";
                        for (const [dx, dy] of sh.cells) ctx.fillRect(GX + (it.x + dx) * CELL + 2, GY + (it.y + dy) * CELL + 2, CELL - 4, CELL - 4);
                    }
                    ctx.restore();
                }
            }

            // 인접 조합 가능 쌍 황금 마법 실선 표시
            if (S.phase === "shop" && !bagOnlyMode) {
                const pairs = findCraftPairs(S.items);
                for (const pr of pairs) {
                    const sa = getRotShape(pr.a.itemId, pr.a.rot), sb = getRotShape(pr.b.itemId, pr.b.rot);
                    const ax = GX + (pr.a.x + sa.w / 2) * CELL, ay = GY + (pr.a.y + sa.h / 2) * CELL;
                    const bx = GX + (pr.b.x + sb.w / 2) * CELL, by = GY + (pr.b.y + sb.h / 2) * CELL;
                    ctx.save();
                    ctx.strokeStyle = "#ffd66b";
                    ctx.lineWidth = 3;
                    ctx.setLineDash([5, 4]);
                    ctx.lineDashOffset = -nowSec * 24;
                    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
                    ctx.restore();
                    const mx = (ax + bx) / 2, my = (ay + by) / 2;
                    rrect(mx - 24, my - 10, 48, 18, 5, "#3b2c14", "#ffd66b");
                    txt("✦조합!", mx, my - 8, "#ffd66b", 11, "center", true);
                }
            }

            // 드래그 중 미리보기 하이라이트 & 별(★) 오버레이
            if (drag) {
                const anc = getDragGridAnchor();
                if (anc) {
                    const chk = checkPlacement(drag.itemId, drag.rot, anc.gx, anc.gy, S.bags, S.items, drag.obj ? drag.obj.uid : -1);
                    for (const [dx, dy] of anc.sh.cells) {
                        const cx = anc.gx + dx, cy = anc.gy + dy;
                        if (cx < 0 || cx >= GW || cy < 0 || cy >= GH) continue;
                        const px = GX + cx * CELL, py = GY + cy * CELL;
                        ctx.fillStyle = chk.ok ? (chk.swapItem ? "#ffb84d66" : "#56e38a66") : "#ff526866";
                        ctx.fillRect(px + 1, py + 1, CELL - 2, CELL - 2);
                    }
                    // 드래그 중 실시간 별(★) 시너지 표시
                    const def = ITEMS[drag.itemId];
                    if (def && !def.isBag && def.stars) {
                        const im = buildItemMap(S.items, drag.obj ? drag.obj.uid : -1);
                        const st = evalStars({ uid: drag.obj ? drag.obj.uid : -99, itemId: drag.itemId, x: anc.gx, y: anc.gy, rot: drag.rot }, im);
                        for (const s of st.list) {
                            if (s.gx < 0 || s.gx >= GW || s.gy < 0 || s.gy >= GH) continue;
                            const sx = GX + s.gx * CELL + CELL / 2, sy = GY + s.gy * CELL + CELL / 2;
                            drawStarShape(sx, sy, s.hit ? 10 : 7.5, s.hit ? "#ffd66b" : "#221e30aa", s.hit ? "#fff6c4" : "#9c93b5");
                        }
                    }
                }
            } else if (hoverItem && hoverItem.inst && hoverItem.inst.inGrid && !ITEMS[hoverItem.itemId].isBag) {
                // 마우스 올린 격자 아이템의 별(★) 표시
                const im = buildItemMap(S.items);
                const st = evalStars(hoverItem.inst, im);
                for (const s of st.list) {
                    if (s.gx < 0 || s.gx >= GW || s.gy < 0 || s.gy >= GH) continue;
                    const sx = GX + s.gx * CELL + CELL / 2, sy = GY + s.gy * CELL + CELL / 2;
                    drawStarShape(sx, sy, s.hit ? 10 : 7.5, s.hit ? "#ffd66b" : "#221e30aa", s.hit ? "#fff6c4" : "#9c93b5");
                }
            }
        }

        function drawShopPanel() {
            // 결투 시작 버튼
            const bFight = { x: 766, y: 48, w: 166, h: 38 };
            const hovF = ptIn(mouse.x, mouse.y, bFight);
            glow(bFight.x + bFight.w / 2, bFight.y + 20, 95, "#ff9a3a", 0.25 + Math.sin(uiT * 3) * 0.1);
            btn(hovF ? "gold" : "red", bFight.x, bFight.y, bFight.w, bFight.h);
            txt(`${D ? "⚔ 준비 완료 (Space)" : "⚔ 결투 시작! (Space)"}`, bFight.x + 83, bFight.y + 11, hovF ? "#1c1524" : "#fff0c8", 14, "center", true);

            panel(SHOP_X - 5, SHOP_Y - 5, SHOP_W + 10, SHOP_H + 10);
            const npc = SHOP_NPCS[shopNpcIdx % SHOP_NPCS.length];
            const nx = SHOP_X + 14, ny = SHOP_Y + 6;
            bust("npc_" + (shopNpcIdx % 4), nx, ny - 1, 38, npc.col);
            txt(`${npc.name}: "${shopNpcLine}"`, nx + 46, SHOP_Y + 15, npc.col, 11.5, "left", true);
            txt(`할인 천장 ${S.pityCounter}/3`, SHOP_X + SHOP_W - 22, SHOP_Y + 16, "#9d94b8", 10.5, "right");

            // 상점 슬롯 5칸
            for (let i = 0; i < 5; i++) {
                const sl = S.shop[i];
                const sr = getShopSlotRect(i);
                if (!sl || sl.sold) {
                    ctx.globalAlpha = 0.45; if (!ready("ui_slot_common") || !ctx.drawImage) rrect(sr.x, sr.y, sr.w, sr.h, 8, "#191624", "#2e2942"); else ctx.drawImage(IMG.ui_slot_common, sr.x, sr.y, sr.w, sr.h); ctx.globalAlpha = 1;
                    txt("판매됨", sr.x + sr.w / 2, sr.y + 64, "#5c5475", 12, "center");
                    continue;
                }
                const def = ITEMS[sl.itemId];
                const rar = RARITY[def.rarity];
                const hov = ptIn(mouse.x, mouse.y, sr);
                if (ready("ui_slot_" + def.rarity)) bake("slot" + def.rarity, sr.x, sr.y, sr.w, sr.h, (g) => g.drawImage(IMG["ui_slot_" + def.rarity], 0, 0, sr.w, sr.h));
                else rrect(sr.x, sr.y, sr.w, sr.h, 8, rar.bg, rar.edge, 1.5);
                glow(sr.x + sr.w / 2, sr.y + 62, 46, rar.edge, hov ? 0.75 : 0.38);
                if (sl.locked) rrect(sr.x - 1, sr.y - 1, sr.w + 2, sr.h + 2, 4, null, "#ffd66b", 2.4);

                rrect(sr.x + sr.w - 25, sr.y + 4, 21, 20, 4, sl.locked ? "#ffd66bcc" : "#140d0acc");
                txt(sl.locked ? "🔒" : "🔓", sr.x + sr.w - 14.5, sr.y + 7, "#fff", 11, "center");

                if (sl.sale) {
                    rrect(sr.x + 4, sr.y + 4, 34, 18, 4, "#ff5c7c", "#ffd6e0");
                    txt("특가!", sr.x + 21, sr.y + 6, "#fff", 10.5, "center", true);
                } else {
                    // 백팩 배틀즈 단점 개선: 보유 아이템과 조합 가능한 상점 재료 즉시 배지 표시
                    const ownedIds = new Set(S.items.map((x) => x.itemId));
                    const canCraft = RECIPES.some((r) => (r.a === sl.itemId && ownedIds.has(r.b)) || (r.b === sl.itemId && ownedIds.has(r.a)));
                    if (canCraft) {
                        rrect(sr.x + 4, sr.y + 4, 48, 18, 4, "#3b2c14", "#ffd66b");
                        txt("✦조합재료", sr.x + 28, sr.y + 6, "#ffd66b", 9.5, "center", true);
                    }
                }

                const ic = getCachedIcon(sl.itemId, 0);
                if (ic) {
                    const sc = Math.min(62 / ic.lw, 66 / ic.lh, 1);
                    const dw = ic.lw * sc, dh = ic.lh * sc;
                    ctx.drawImage(ic, sr.x + (sr.w - dw) / 2, sr.y + 28 + (66 - dh) / 2, dw, dh);
                }
                fit(def.name, sr.x + sr.w / 2, sr.y + 101, rar.col, 11.5, "center", true, sr.w - 12);
                const canBuy = S.gold >= sl.price;
                if (!canBuy) rrect(sr.x + 2, sr.y + 28, sr.w - 4, 70, 4, "#14101fa8");
                rrect(sr.x + 16, sr.y + 119, sr.w - 32, 20, 4, "#120b08d0", canBuy ? "#d99b26" : "#6e3b47", 1);
                txt(`🪙 ${sl.price}`, sr.x + sr.w / 2, sr.y + 123, canBuy ? "#ffd66b" : "#ff6b81", 12, "center", true);
            }

            // 새로고침 단추
            const rCost = S.rerollsThisRound < 2 ? 1 : 2;
            const rb = { x: SHOP_X + 12, y: SHOP_Y + 204, w: 136, h: 36 };
            btn(S.gold >= rCost ? "blue" : "off", rb.x, rb.y, rb.w, rb.h);
            txt(`🎲 새로고침 (${rCost}G·D)`, rb.x + rb.w / 2, rb.y + 10, S.gold >= rCost ? "#f4eefb" : "#776e91", 12.5, "center", true);

            // 희망 태그 선택기
            txt("🎯 희망 태그 집중 (리롤 보장):", SHOP_X + 14, SHOP_Y + 247, "#b8b0d1", 11.5);
            const focusTags = ["weapon", "armor", "alchemy", "nature", "fire", "magic"];
            focusTags.forEach((tg, i) => {
                const bx = SHOP_X + 12 + i * 50, by = SHOP_Y + 266;
                const on = S.focusTag === tg;
                const ti = TAG_INFO[tg];
                btn(on ? "gold" : "wood", bx, by, 47, 33);
                txt(ti.icon, bx + 23, by + 3, ti.col, 12, "center");
                txt(ti.name, bx + 23, by + 19, on ? "#1d1a26" : "#e8dcc0", 9, "center", on);
            });

            // 판매 상자 & 제련 모루
            const hovSell = drag && ptIn(mouse.x, mouse.y, SELL_BOX);
            btn("red", SELL_BOX.x, SELL_BOX.y, SELL_BOX.w, SELL_BOX.h);
            if (hovSell || (drag && drag.kind !== "shop")) rrect(SELL_BOX.x, SELL_BOX.y, SELL_BOX.w, SELL_BOX.h, 5, null, "#ffd66b", hovSell ? 3 : 1.5);
            txt("💰 판매", SELL_BOX.x + 40, SELL_BOX.y + 9, "#ff9bb0", 12.5, "center", true);
            txt("절반 환급", SELL_BOX.x + 40, SELL_BOX.y + 28, "#f0d0c8", 10, "center");

            const hovAnv = drag && ptIn(mouse.x, mouse.y, ANVIL_BOX);
            btn(S.anvilUsed ? "off" : "blue", ANVIL_BOX.x, ANVIL_BOX.y, ANVIL_BOX.w, ANVIL_BOX.h);
            if (!S.anvilUsed && drag && drag.kind !== "shop") rrect(ANVIL_BOX.x, ANVIL_BOX.y, ANVIL_BOX.w, ANVIL_BOX.h, 5, null, "#ffd66b", hovAnv ? 3 : 1.5);
            txt("⚒ 제련", ANVIL_BOX.x + 39, ANVIL_BOX.y + 9, S.anvilUsed ? "#6e6785" : "#8cc8ff", 12.5, "center", true);
            txt(S.anvilUsed ? "사용완료" : "동급변환", ANVIL_BOX.x + 39, ANVIL_BOX.y + 28, "#d0dcf0", 10, "center");
        }

        const tipOf = (x, y, w, h, name, text) => ({ r: { x, y, w, h }, name, text });
        const BUTTON_TIPS = [
            tipOf(32, 54, 92, 30, "↩ 되돌리기 (Z)", "방금 한 배치를 한 단계 되돌립니다."),
            tipOf(130, 54, 112, 30, "🎒 가방 이동 (Tab)", "켜면 아이템 대신 가방을 집어 옮깁니다. 가방 위의 아이템도 함께 움직입니다. 가방을 돌리면 아이템은 보관함으로 갑니다."),
            tipOf(248, 54, 96, 30, "📥 꺼내기", "가방 안의 모든 아이템을 임시 보관함으로 내려놓습니다."),
            tipOf(350, 54, 92, 30, "✨ 자동배치 (Q)", "보관함의 아이템을 가방의 빈자리에 자동으로 넣습니다."),
            tipOf(766, 48, 166, 38, "⚔ 결투 시작 (Space)", "지금 배낭 그대로 전투를 시작합니다. 보관함에 있는 아이템은 싸우지 않습니다."),
            tipOf(450, 300, 136, 36, "🎲 새로고침 (D)", "상점 물건을 새로 진열합니다. 자물쇠를 잠근 물건은 남습니다."),
            tipOf(450, 362, 296, 32, "🎯 희망 태그 집중", "원하는 종류를 하나 고르면 새로고침할 때 그 종류가 최소 1개 나옵니다. 다시 누르면 해제됩니다."),
            tipOf(SELL_BOX.x, SELL_BOX.y, SELL_BOX.w, SELL_BOX.h, "💰 판매", "아이템이나 가방을 여기로 끌어다 놓으면 값의 절반을 돌려받습니다."),
            tipOf(ANVIL_BOX.x, ANVIL_BOX.y, ANVIL_BOX.w, ANVIL_BOX.h, "⚒ 제련 모루", "아이템을 여기로 끌어다 놓으면 같은 등급의 다른 아이템으로 바꿉니다. 라운드마다 한 번만 쓸 수 있습니다."),
        ];

        function updateCursor() {
            let c = "default";
            const at = (x, y, w, h) => ptIn(mouse.x, mouse.y, { x, y, w, h });
            if (drag) c = "grabbing";
            else if (showCodexModal || showVolModal || at(792, 12, 142, 26)) c = "pointer";
            else if (S.phase === "select") c = at(34, 150, 898, 382) || at(W / 2 - 312, 111, 624, 31) ? "pointer" : c;
            else if (S.phase === "shop") {
                if (hoverItem && hoverItem.price === undefined) c = "grab";
                else if (hoverItem) c = S.gold >= hoverItem.price ? "grab" : "not-allowed";
                else if (BUTTON_TIPS.some((t) => ptIn(mouse.x, mouse.y, t.r))) c = "pointer";
            } else if (at(642, 50, 290, 30) || (S.phase === "result" && at(754, 360, 168, 40)) || S.phase === "relic" || S.phase === "gameover") c = "pointer";
            if (canvas.style.cursor !== c) canvas.style.cursor = c;
        }

        function drawTrayAndTooltip() {
            // 하단 좌측: 임시 보관함 (창고)
            panel(TRAY_X - 13, TRAY_Y - 2, TRAY_W + 26, TRAY_H + 14, "panel", 20);
            const trayItems = S.items.filter((x) => !x.inGrid);
            txt(`📦 임시 보관함 (${trayItems.length}개 · 가방 정리용 자유 선반)`, TRAY_X + 12, TRAY_Y + 11, "#e8d8b0", 12, "left", true);
            if (!trayItems.length && S.phase === "shop") {
                [["1", "상점 물건을 끌어서 가방 칸에 놓기"], ["2", "★ 자리와 ✦조합 실선 맞추기"], ["3", "[결투 시작] 또는 Space 누르기"]].forEach(([n, t], i) => {
                    const yy = TRAY_Y + 42 + i * 32;
                    rrect(TRAY_X + 18, yy, 22, 22, 11, "#ffd66b");
                    txt(n, TRAY_X + 29, yy + 4, "#1d1a26", 12, "center", true);
                    txt(t, TRAY_X + 50, yy + 4, "#d7d0e8", 12.5);
                });
            }
            for (const it of trayItems) {
                const def = ITEMS[it.itemId], rar = RARITY[def.rarity];
                if (ready("ui_cell0")) { ctx.drawImage(IMG.ui_cell0, it.sx - 23, it.sy - 23, 46, 46); rrect(it.sx - 21, it.sy - 21, 42, 42, 4, rar.bg + "90", rar.edge, 1.4); }
                else rrect(it.sx - 23, it.sy - 23, 46, 46, 7, rar.bg, rar.edge);
                const ic = getCachedIcon(it.itemId, it.rot);
                if (ic) {
                    const sc = Math.min(38 / ic.lw, 38 / ic.lh, 1);
                    ctx.drawImage(ic, it.sx - (ic.lw * sc) / 2, it.sy - (ic.lh * sc) / 2, ic.lw * sc, ic.lh * sc);
                }
            }

            // 하단 우측: 상세 아이템 정보 & 조합식 툴팁 또는 전투 실시간 기여도 미터기
            panel(INFO_X - 5, INFO_Y - 2, INFO_W + 10, INFO_H + 14, "parch", 20);
            ink = true; // 이 아래는 양피지 위 (frame 에서 되돌림)
            if ((S.phase === "battle" || S.phase === "result") && battle && !hoverItem) {
                drawContributionMeter(INFO_X, INFO_Y, INFO_W, INFO_H);
                return;
            }
            const tip = !hoverItem && !drag && S.phase === "shop" && BUTTON_TIPS.find((t) => ptIn(mouse.x, mouse.y, t.r));
            if (tip) {
                ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 2; ctx.strokeRect(tip.r.x - 2, tip.r.y - 2, tip.r.w + 4, tip.r.h + 4);
                txt(tip.name, INFO_X + 14, INFO_Y + 12, "#ffd66b", 15, "left", true);
                wrapText(tip.text, INFO_X + 14, INFO_Y + 42, INFO_W - 28, 19, "#dfd8f0", 12.5);
                return;
            }
            if (!hoverItem && typeof GameHub !== "undefined" && GameHub.touch) {
                fit("💡 물건을 살짝 누르면 설명이 보입니다.", INFO_X + 16, INFO_Y + 18, "#9c94b8", 14, "left", false, INFO_W - 32);
                fit("• 손가락으로 끌어서 가방에 놓거나 판매합니다.", INFO_X + 16, INFO_Y + 46, "#cbc3e0", 14, "left", false, INFO_W - 32);
                fit("• 회전: 누른 뒤 ⟳ 단추 (끄는 중엔 다른 손가락 톡)", INFO_X + 16, INFO_Y + 74, "#ffd66b", 14, "left", false, INFO_W - 32);
                return;
            }
            if (!hoverItem) {
                fit("💡 아이템 위에 마우스를 올리면 상세 능력치·시너지·조합식이 표시됩니다.", INFO_X + 16, INFO_Y + 18, "#9c94b8", 12.5, "left", false, INFO_W - 32);
                fit("• 회전: ⟳ 단추 · 우클릭 · 휠 · [R]   • [Z]: 배치 되돌리기   • [Tab]: 가방만 옮기기", INFO_X + 16, INFO_Y + 46, "#cbc3e0", 12, "left", false, INFO_W - 32);
                fit("• 인접한 재료에 황금 실선(✦조합!)이 뜨면 다음 라운드에 상위 장비로 합체됩니다.", INFO_X + 16, INFO_Y + 70, "#ffd66b", 12, "left", false, INFO_W - 32);
                fit("• 원하는 아이템이 안 나올 땐 [희망 태그 집중]과 [⚒ 제련 모루]를 활용하세요!", INFO_X + 16, INFO_Y + 94, "#8cc8ff", 12, "left", false, INFO_W - 32);
                return;
            }

            const def = ITEMS[hoverItem.itemId];
            if (!def) return;
            const rar = RARITY[def.rarity];
            txt(def.name, INFO_X + 14, INFO_Y + 11, rar.col, 15, "left", true);
            const tagStr = def.tags.map((t) => `${TAG_INFO[t].icon}${TAG_INFO[t].name}`).join(" · ");
            txt(`[${rar.name}]  ${tagStr}`, INFO_X + INFO_W - 14, INFO_Y + 13, "#bdb5d4", 12, "right");

            // 핵심 수치 요약줄
            const specs = [];
            if (def.dmg) specs.push(`피해 ${def.dmg[0]}~${def.dmg[1]}`);
            if (def.block) specs.push(`방어 +${def.block}`);
            if (def.heal) specs.push(`회복 +${def.heal}`);
            if (def.cd) specs.push(`쿨타임 ${def.cd}초`);
            if (def.stam != null) specs.push(`스태미나 ${def.stam}`);
            if (def.uses) specs.push(`${def.uses}회 발동`);
            if (specs.length) txt(specs.join("  |  "), INFO_X + 14, INFO_Y + 34, "#ffd66b", 12, "left", true);

            if (def.synergyDesc) fit(def.synergyDesc, INFO_X + 14, INFO_Y + 54, "#7fe39b", 12, "left", true, INFO_W - 28);
            wrapText(def.desc, INFO_X + 14, INFO_Y + (def.synergyDesc ? 74 : 56), INFO_W - 28, 16, "#dfd8f0", 12);

            // 관련 조합식 안내
            const recs = RECIPES.filter((r) => r.a === def.id || r.b === def.id);
            if (recs.length) {
                const rStr = recs.map((r) => {
                    const mate = r.a === def.id ? ITEMS[r.b].name : ITEMS[r.a].name;
                    return `+ ${mate} ⇒ ${ITEMS[r.out].name}`;
                }).join("   ");
                fit(`✦ 조합식: ${rStr}`, INFO_X + 14, INFO_Y + 126, "#ffd66b", 11.5, "left", true, INFO_W - 28);
            }
        }

        function drawBattleStage() {
            if (!battle) return;
            // 상단 배속 & 전술 스킬 단추
            const speeds = ["1x", "2x", "4x"];
            speeds.forEach((lb, i) => {
                const on = S.speedIdx === i;
                btn(on ? "gold" : "wood", 642 + i * 44, 51, 41, 28);
                txt(lb, 662 + i * 44, 58, on ? "#1d1a26" : "#f4eefb", 12, "center", true);
            });

            const cls = CLASSES.find((c) => c.id === S.classId);
            const canTac = S.phase === "battle" && !battle.done && !battle.player.tacticUsed && !battle.duel;
            if (canTac) glow(859, 65, 95, "#b06aff", 0.3 + Math.sin(uiT * 4) * 0.12);
            btn(canTac ? "purple" : "off", 784, 49, 150, 32);
            txt(canTac ? `⚡ ${cls.tactic.name}(Space)` : battle.duel && !battle.player.tacticUsed ? "⚡ 위기 때 자동 발동" : "⚡ 전술 사용됨", 859, 58, canTac ? "#fff" : "#787091", 11.5, "center", true);

            // 전투 무대: 라운드에 따라 성 안뜰 → 숲 유적 → 용암 왕좌
            const akey = ["arena_castle", "arena_forest", "arena_lava"][Math.floor((S.round - 1) / 2) % 3];
            const ax = SHOP_X, ay = SHOP_Y, tt = uiT;
            ctx.save();
            rrect(ax, ay, SHOP_W, SHOP_H, 4, "#181426"); ctx.clip();
            if (battle.quake > 0) ctx.translate((Math.random() - 0.5) * battle.quake * 16, (Math.random() - 0.5) * battle.quake * 12);
            cover(akey, ax - 4, ay - 4, SHOP_W + 8, SHOP_H + 8);
            const fl = 0.22 + Math.sin(tt * 11) * 0.04 + Math.sin(tt * 17.3) * 0.04;
            if (akey === "arena_castle") { glow(ax + 64, ay + 198, 100, "#ff8a3a", fl); glow(ax + 430, ay + 198, 100, "#ff8a3a", fl); motes(ax, ay, SHOP_W, SHOP_H, tt, "#ffb060", 14); }
            else if (akey === "arena_forest") { glow(ax + 247, ay + 190, 120, "#3affd0", fl); motes(ax, ay, SHOP_W, SHOP_H, tt, "#c8ff8a", 22); }
            else { glow(ax + 140, ay + 205, 100, "#ff7a2a", fl); glow(ax + 354, ay + 205, 100, "#ff7a2a", fl); motes(ax, ay, SHOP_W, SHOP_H, tt * 1.7, "#ff9a3a", 34); }

            const FY = ay + 224, done = battle.done, ease = (v) => Math.sin(Math.min(1, v) * Math.PI);
            const pose = (f, enemy) => {
                const sh = enemy ? battle.eShake : battle.pShake, lu = enemy ? battle.eLunge : battle.pLunge, dir = enemy ? -1 : 1;
                const lost = done && (enemy ? battle.win : !battle.win), hop = done && !lost ? Math.abs(Math.sin(tt * 6)) * 12 : 0;
                const fx = ax + (enemy ? 368 : 126) + (lost ? 46 * dir : 0) + ease(lu) * 58 * dir + (sh > 0 ? (Math.random() - 0.5) * 7 - dir * sh * 40 : 0);
                person(enemy ? battle.foeData.artKey : "hero_" + f.classId, fx, FY - hop - (lost ? 16 : 0), 142, enemy, { t: tt + (enemy ? 1.3 : 0), hit: sh, rot: lost ? -1.35 : ease(lu) * 0.16, alpha: lost ? 0.75 : 1 });
                if (f.block > 0 && !lost) { // 방어막
                    ctx.save(); ctx.globalAlpha = 0.28 + Math.sin(tt * 4) * 0.08; ctx.strokeStyle = "#8ac8ff"; ctx.lineWidth = 3;
                    ctx.beginPath(); ctx.ellipse(fx, FY - 58, 56, 66, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 0.1; ctx.fillStyle = "#6ab0ff"; ctx.fill(); ctx.restore();
                }
            };
            pose(battle.player, false); pose(battle.enemy, true);
            drawSlashes();
            ctx.restore();
            nine("panel", SHOP_X - 7, SHOP_Y - 7, SHOP_W + 14, SHOP_H + 14, 46, 22, true);

            rrect(SHOP_X + 118, SHOP_Y + 7, SHOP_W - 236, 20, 5, "#140d0ae0", "#a87a3a", 1);
            fit(`⏱ ${battle.time.toFixed(1)}초 · ${battle.arenaModName || ""}${battle.time >= 18 ? "  ⚠피로도!" : ""}`, SHOP_X + SHOP_W / 2, SHOP_Y + 10, battle.time >= 18 ? "#ff6b81" : "#e8d8b0", 11, "center", true, SHOP_W - 250);

            drawFighterHUD(battle.player, SHOP_X + 14, SHOP_Y + 31, 218, false);
            drawFighterHUD(battle.enemy, SHOP_X + 262, SHOP_Y + 31, 218, true);
            txt("VS", SHOP_X + SHOP_W / 2, SHOP_Y + 46, "#ffd66b", 17, "center", true);

            // 적 미니 가방 미리보기 (상대가 무슨 빌드를 썼는지 투명하게 공개!)
            if (S.phase === "battle") drawMiniEnemyGrid(SHOP_X + SHOP_W / 2 - 54, SHOP_Y + 218);

            // 결과 오버레이 배너 & 한 줄 승패 진단 + 다음 라운드 버튼
            if (S.phase === "result") {
                const topStat = Object.values(battle.player.stats)
                    .map((s) => ({ name: s.name, total: Math.round(s.dmg + s.block + s.heal), dmg: Math.round(s.dmg) }))
                    .sort((a, b) => b.total - a.total)[0];
                const totalDmg = Object.values(battle.player.stats).reduce((a, s) => a + s.dmg, 0) || 1;
                const insight = battle.win
                    ? (topStat ? `핵심 승인: [${topStat.name}] (${Math.round((topStat.dmg / totalDmg) * 100)}% 딜 기여)` : "균형 잡힌 빌드로 승리!")
                    : (battle.player.debuffs.poison >= 4 ? `패인: 독 누적(${battle.player.debuffs.poison}) → 정화/회복 보강 추천`
                        : battle.player.stam < 1.0 ? "패인: 스태미나 부족 → 바나나/질풍 물약 추천"
                        : "패인: 화력·방어 부족 → 조합/유물 시너지 강화 추천");
                btn(battle.win ? "green" : "red", SHOP_X + 12, SHOP_Y + 252, 298, 52);
                txt(battle.duel ? (battle.win ? "🏆 라운드 승리!" : "💔 라운드 패배…") : battle.win ? "🏆 결투 승리! 트로피 +1" : "💔 결투 패배… 목숨 -1", SHOP_X + 161, SHOP_Y + 257, battle.win ? "#88ffad" : "#ff94a6", 14, "center", true);
                fit(insight, SHOP_X + 161, SHOP_Y + 281, "#fff4dc", 10.5, "center", true, 280);

                const nb = { x: 754, y: 356, w: 168, h: 42 };
                btn("gold", nb.x, nb.y, nb.w, nb.h);
                txt("다음 라운드 ▶ (Space)", nb.x + 84, nb.y + 13, "#1d1a26", 13, "center", true);
            }
        }

        function drawFighterHUD(f, x, y, w, isEnemy) {
            rrect(x, y, w, 60, 6, "#170f0be8", isEnemy ? "#c04a4a" : "#4a9a5a", 1.6);
            fit(f.name, x + 9, y + 5, isEnemy ? "#ffb0a0" : "#b8f0b8", 12.5, "left", true, w - 18);

            // 전투 중 NPC / 플레이어 말풍선 대사 (캐릭터·이름표와 겹치지 않도록 카드 하단 여백에 표시)
            const sp = isEnemy ? battle.eSpeech : battle.pSpeech;
            if (sp && sp.timer > 0 && sp.text) {
                const bw = Math.min(172, sp.text.length * 11 + 22);
                const bx = isEnemy ? SHOP_X + SHOP_W - 14 - bw : SHOP_X + 14;
                const by = SHOP_Y + 228;
                rrect(bx, by, bw, 21, 7, "#f0dcaef2", isEnemy ? "#a03030" : "#2f7a3f", 1.5);
                fit(sp.text, bx + bw / 2, by + 4, "#2a1a10", 10.5, "center", true, bw - 12);
            }

            // 체력 & 방어도 바
            const hpPct = Math.max(0, f.hp / f.maxHp);
            rrect(x + 8, y + 23, w - 16, 16, 3, "#0c0706", "#8a6430", 1);
            if (hpPct > 0) { const hg = ctx.createLinearGradient(0, y + 24, 0, y + 38); const cc = isEnemy ? ["#ff7a6a", "#a01828"] : ["#7af08a", "#1f7a3a"]; hg.addColorStop(0, cc[0]); hg.addColorStop(1, cc[1]); rrect(x + 9, y + 24, Math.max(4, (w - 18) * hpPct), 14, 2, hg); }
            txt(`HP ${f.hp}/${f.maxHp}${f.block > 0 ? `  🛡+${f.block}` : ""}`, x + w / 2, y + 24.5, "#fff", 11, "center", true);

            // 스태미나 바
            const stPct = Math.max(0, f.stam / f.maxStam);
            rrect(x + 8, y + 42, w - 16, 12, 3, "#0c0706", "#8a6430", 1);
            if (stPct > 0) rrect(x + 9, y + 43, Math.max(3, (w - 18) * stPct), 10, 2, "#c88a1a");
            txt(`스태미나 ${f.stam.toFixed(1)}`, x + w / 2, y + 42, "#fff5cc", 9, "center");

            // 버프 / 디버프 배지
            const badges = [];
            if (f.buffs.heat > 0) badges.push([`🔥${f.buffs.heat}`, "#ff945e"]);
            if (f.buffs.luck > 0) badges.push([`🍀${f.buffs.luck}`, "#7fe39b"]);
            if (f.buffs.thorns > 0) badges.push([`🌵${f.buffs.thorns}`, "#a8e870"]);
            if (f.buffs.regen > 0) badges.push([`💚${f.buffs.regen}`, "#5ce09b"]);
            if (f.buffs.mana > 0) badges.push([`✦${f.buffs.mana}`, "#78c4ff"]);
            if (f.buffs.empower > 0) badges.push([`💢${f.buffs.empower}`, "#ff7a8a"]);
            if (f.debuffs.poison > 0) badges.push([`☠${f.debuffs.poison}`, "#a6ff5e"]);
            if ((f.debuffs.chill || 0) > 0) badges.push([`❄${f.debuffs.chill}`, "#8ce8ff"]);
            let bx = x + 2;
            for (const [lb, col] of badges.slice(0, 6)) {
                rrect(bx, y + 63, 33, 17, 4, "#140d0ac8");
                txt(lb, bx + 2, y + 65, col, 10.5, "left", true);
                bx += 35;
            }
        }

        function drawMiniEnemyGrid(ox, oy) {
            const cs = 12;
            oy += 3;
            rrect(ox - 5, oy - 14, GW * cs + 9, GH * cs + 18, 5, "#140d0ae6", "#a87a3a", 1.2);
            txt("적 배낭", ox + GW * cs / 2, oy - 12.5, "#e8d8b0", 9, "center");
            const bm = battle.enemy.bagMap;
            for (let y = 0; y < GH; y++) {
                for (let x = 0; x < GW; x++) {
                    ctx.fillStyle = bm[y][x] ? "#6a4a34" : "#1e1713";
                    ctx.fillRect(ox + x * cs, oy + y * cs, cs - 1, cs - 1);
                }
            }
            for (const u of battle.enemy.items) {
                const sh = getRotShape(u.itemId, u.rot);
                const col = RARITY[u.def.rarity].col;
                for (const [dx, dy] of sh.cells) {
                    ctx.fillStyle = u.flash > 0 ? "#ffffff66" : col + "44";
                    ctx.fillRect(ox + (u.x + dx) * cs, oy + (u.y + dy) * cs, cs - 1, cs - 1);
                }
                const ic = getCachedIcon(u.itemId, u.rot);
                if (ic) ctx.drawImage(ic, ox + u.x * cs, oy + u.y * cs, sh.w * cs, sh.h * cs);
            }
        }

        // 조사 보고서 3번 제안: 실시간 전투 기여도 미터기 (피해/방어/회복 막대그래프)
        function drawContributionMeter(x, y, w, h) {
            txt("📊 내 아이템 전투 기여도 미터기 (피해 빨강 · 방어 파랑 · 회복 초록)", x + 14, y + 10, "#ffd66b", 12.5, "left", true);
            const rows = Object.values(battle.player.stats)
                .map((s) => ({ ...s, total: Math.round(s.dmg + s.block + s.heal) }))
                .sort((a, b) => b.total - a.total)
                .slice(0, 5);
            if (!rows.length) {
                txt("아직 발동된 아이템 기록이 없습니다.", x + 14, y + 40, "#8e86a8", 12);
                return;
            }
            const maxV = Math.max(10, rows[0].total);
            rows.forEach((r, i) => {
                const ry = y + 34 + i * 22;
                txt(r.name, x + 14, ry + 1, "#dfd8f0", 11.5, "left", true);
                const barX = x + 132, barW = 248;
                ctx.fillStyle = "#5a3c2455";
                ctx.fillRect(barX, ry + 2, barW, 13);
                let curX = barX;
                const seg = (val, col) => {
                    if (val <= 0) return;
                    const sw = (val / maxV) * barW;
                    ctx.fillStyle = col;
                    ctx.fillRect(curX, ry + 2, sw, 13);
                    curX += sw;
                };
                seg(r.dmg, "#ff6b81");
                seg(r.block, "#6eb8ff");
                seg(r.heal, "#6fe39b");
                fit(`${Math.round(r.dmg)}딜 / ${Math.round(r.block)}방 / ${Math.round(r.heal)}힐 (${r.triggers}회)`, barX + barW + 8, ry + 2, "#b8b0d1", 10.5, "left", true, 88);
            });
        }

        function drawGameOver() {
            ctx.fillStyle = "#0a0605b0";
            ctx.fillRect(0, 48, W, H - 48);
            const won = S.wins >= S.targetWins;
            if (won) { glow(W / 2, 200, 420, "#ffc040", 0.35); motes(0, 40, W, H - 40, uiT * 2, "#ffd66b", 60); }
            panel(W / 2 - 262, 108, 524, 416, "panel", 28);
            person("hero_" + S.classId, 112, 520, 210, false, { t: uiT, rot: won ? 0 : -0.12 });
            txt(won ? "👑 배낭 결투단 우승 달성!" : "💀 여정이 끝났습니다", W / 2, 146, won ? "#ffd66b" : "#ff7a8f", 24, "center", true);
            const cls = CLASSES.find((c) => c.id === S.classId);
            txt(`${cls ? cls.name : ""} · 도달 라운드 ${S.round} · 최종 ${S.wins}승 (남은 목숨 ${S.lives})`, W / 2, 186, "#dfd8f0", 14, "center");

            // 최종 장착 빌드 요약
            txt("최종 배낭 핵심 장비:", W / 2, 224, "#ffd66b", 13, "center", true);
            const placed = S.items.filter((x) => x.inGrid).slice(0, 8);
            placed.forEach((it, idx) => {
                const px = W / 2 - 184 + (idx % 4) * 94, py = 252 + Math.floor(idx / 4) * 86;
                const def = ITEMS[it.itemId];
                rrect(px, py, 84, 74, 5, RARITY[def.rarity].bg + "c0", RARITY[def.rarity].edge);
                const ic = getCachedIcon(it.itemId, 0);
                if (ic) {
                    const sc = Math.min(44 / ic.lw, 44 / ic.lh, 1);
                    ctx.drawImage(ic, px + (84 - ic.lw * sc) / 2, py + 6 + (44 - ic.lh * sc) / 2, ic.lw * sc, ic.lh * sc);
                }
                fit(def.name, px + 42, py + 56, RARITY[def.rarity].col, 10.5, "center", true, 78);
            });

            // 온라인 순위 판
            const day = rankDay(), rb = RANK_BOX;
            panel(rb.x, rb.y, rb.w, rb.h, "panel", 24);
            fit(day ? "🏆 오늘의 도전 순위" : "🏆 온라인 순위", rb.x + rb.w / 2, rb.y + 16, "#ffd66b", 14, "center", true, rb.w - 30);
            let nick = ""; try { nick = localStorage.getItem(NICK_KEY) || ""; } catch { /* 무시 */ }
            drawRankRows(Rank.load(day), rb.x + 16, rb.y + 40, rb.w - 32, 26, nick);
            fit(rankMsg || `내 점수 ${scoreOf().toLocaleString()}점`, rb.x + rb.w / 2, rb.y + 311, rankState === "sent" ? "#a8f0b0" : "#ffe6a8", 12, "center", true, rb.w - 30);
            if (rankState !== "sent") {
                btn(rankState === "idle" ? "green" : "off", RANK_BTN.x, RANK_BTN.y, RANK_BTN.w, RANK_BTN.h);
                txt("순위에 올리기", RANK_BTN.x + RANK_BTN.w / 2, RANK_BTN.y + 9, "#f4eefb", 13, "center", true);
            }

            if (won && S.targetWins === 10 && S.lives > 0) {
                btn("purple", W / 2 - 210, 454, 196, 44);
                txt("🔥 15승 서바이벌 연장!", W / 2 - 112, 468, "#fff", 14, "center", true);
                btn("gold", W / 2 + 14, 454, 196, 44);
                txt("새 모험 시작", W / 2 + 112, 468, "#1d1a26", 14, "center", true);
            } else {
                btn("gold", W / 2 - 98, 454, 196, 44);
                txt("새 모험 시작", W / 2, 468, "#1d1a26", 14, "center", true);
            }
        }

        function drawCodexModal() {
            if (!showCodexModal) return;
            ctx.fillStyle = "#0d0b14cc";
            ctx.fillRect(0, 0, W, H);
            const pop = { x: 64, y: 54, w: W - 128, h: H - 92 };
            panel(pop.x - 6, pop.y - 6, pop.w + 12, pop.h + 12, "panel", 28);

            const tabs = [`✦ 조합식 사전 (${RECIPES.length})`, `🎒 장비 도감 (${Object.keys(ITEMS).length})`, "🏆 명예의 전당", "👑 온라인 순위"];
            tabs.forEach((lb, i) => {
                const on = codexTab === i;
                btn(on ? "gold" : "wood", pop.x + 16 + i * 142, pop.y + 10, 136, 29);
                txt(lb, pop.x + 83 + i * 142, pop.y + 17, on ? "#1d1a26" : "#f4eefb", 12, "center", true);
            });
            btn("red", pop.x + pop.w - 76, pop.y + 10, 64, 29);
            txt("닫기(K)", pop.x + pop.w - 43, pop.y + 17, "#fff", 11.5, "center", true);

            const cx = pop.x + 18, cy = pop.y + 50, cw = pop.w - 36;
            const codex = getCodexMap();

            if (codexTab === 0) {
                txt(`총 ${RECIPES.length}종의 인접 조합식! 재료를 맞닿게 배치하면 다음 라운드에 자동 합체됩니다.`, cx, cy, "#cbc3e0", 12);
                RECIPES.forEach((r, idx) => {
                    const col = idx % 3, row = Math.floor(idx / 3);
                    const rw = Math.floor((cw - 16) / 3), rh = 44;
                    const rx = cx + col * (rw + 8), ry = cy + 24 + row * 50;
                    const A = ITEMS[r.a], B = ITEMS[r.b], O = ITEMS[r.out];
                    if (!A || !B || !O) return;
                    const seen = !!codex[r.out];
                    rrect(rx, ry, rw, rh, 4, seen ? "#3a2618e0" : "#140d0ad0", seen ? RARITY[O.rarity].edge : "#6a4a2a", 1.2);
                    [[r.a, rx + 6], [r.b, rx + 34]].forEach(([id, ix]) => {
                        const ic = getTrimmedIcon(id);
                        if (!ic) return;
                        const k = Math.min(24 / ic.lw, 32 / ic.lh, 1);
                        ctx.drawImage(ic, ix + (24 - ic.lw * k) / 2, ry + 6 + (32 - ic.lh * k) / 2, ic.lw * k, ic.lh * k);
                    });
                    txt("+", rx + 32, ry + 14, "#ffd66b", 11, "center", true);
                    fit(`${A.name} + ${B.name}`, rx + 64, ry + 7, "#d7d0e8", 9.5, "left", false, rw - 70);
                    txt(`⇒ ${O.name}${seen ? " ✓" : ""}`, rx + 64, ry + 23, seen ? RARITY[O.rarity].col : "#8f87ab", 10.5, "left", true);
                });
            } else if (codexTab === 1) {
                const all = Object.values(ITEMS);
                const foundN = all.filter((it) => codex[it.id]).length;
                txt(`발견한 장비 및 유물: ${foundN} / ${all.length}종 (상점 구매 · 조합 · 유물 획득 시 자동 등록)`, cx, cy, "#ffd66b", 12.5, "left", true);
                const cols = 12, cellW = Math.floor(cw / cols), cellH = 55;
                all.forEach((it, idx) => {
                    const gx = cx + (idx % cols) * cellW, gy = cy + 26 + Math.floor(idx / cols) * (cellH + 4);
                    const seen = !!codex[it.id];
                    rrect(gx, gy, cellW - 5, cellH, 6, seen ? RARITY[it.rarity].bg : "#140d0ad0", seen ? RARITY[it.rarity].edge : "#5a4028", 1.2);
                    const ic = getCachedIcon(it.id, 0);
                    if (ic) {
                        ctx.save();
                        if (!seen) ctx.globalAlpha = 0.25;
                        const sc = Math.min(28 / ic.lw, 28 / ic.lh, 1);
                        ctx.drawImage(ic, gx + (cellW - 5 - ic.lw * sc) / 2, gy + 5 + (28 - ic.lh * sc) / 2, ic.lw * sc, ic.lh * sc);
                        ctx.restore();
                    }
                    fit(seen ? it.name : "???", gx + (cellW - 5) / 2, gy + 39, seen ? RARITY[it.rarity].col : "#8a7a68", 10, "center", true, cellW - 9);
                });
            } else if (codexTab === 3) {
                let nick = ""; try { nick = localStorage.getItem(NICK_KEY) || ""; } catch { /* 무시 */ }
                const td = todaySeedInfo().label, hw = (cw - 20) / 2;
                [["", "🏆 전체 순위"], [td, `📅 오늘의 도전 (${td})`]].forEach(([d, title], i) => {
                    const x = cx + i * (hw + 20);
                    txt(title, x + hw / 2, cy, "#ffd66b", 14, "center", true);
                    drawRankRows(Rank.load(d), x, cy + 26, hw, 36, nick);
                });
                txt("모험이 끝난 화면에서 닉네임을 적고 올릴 수 있습니다. 순위를 볼 때와 올릴 때만 인터넷을 씁니다.", cx + cw / 2, cy + 398, "#d8c8a8", 10.5, "center");
            } else {
                const hof = getHallOfFame();
                txt("🏆 역대 10승/15승 달성 우승 기록 (최근 12회)", cx, cy, "#ffd66b", 13, "left", true);
                if (!hof.length) {
                    txt("아직 우승 기록이 없습니다. 첫 10승을 달성해 명예의 전당에 이름을 올려 보세요!", cx, cy + 40, "#9d94b8", 13);
                } else {
                    hof.slice(0, 7).forEach((h, i) => {
                        const ry = cy + 28 + i * 56;
                        rrect(cx, ry, cw, 50, 5, "#140d0ad0", h.daily ? "#ffd66b" : "#8a6430");
                        txt(`${i + 1}. [${h.className}] ${h.wins}승 우승! (${h.date}${h.daily ? " · 오늘의 도전" : ""} · R${h.round} · 남은 목숨 ${h.lives})`, cx + 14, ry + 9, "#f4eefb", 12.5, "left", true);
                        const names = (h.items || []).map((id) => ITEMS[id] ? ITEMS[id].name : id).join(" · ");
                        txt(`핵심 장비: ${names}`, cx + 14, ry + 29, "#b8b0d1", 11);
                    });
                }
            }
        }

        function drawVolumeModal() {
            if (!showVolModal) return;
            const o = BpAudio.getOpts();
            const pop = { x: W / 2 - 150, y: H / 2 - 90, w: 300, h: 180 };
            panel(pop.x - 6, pop.y - 6, pop.w + 12, pop.h + 12, "panel", 24);
            txt("🔊 소리 크기 설정 (전체 음소거: M)", pop.x + 150, pop.y + 16, "#ffd66b", 13.5, "center", true);

            txt(`배경음악 ${Math.round(o.bgmVol * 100)}%`, pop.x + 16, pop.y + 59, "#dfd8f0", 12);
            rrect(pop.x + 96, pop.y + 56, 170, 20, 3, "#0c0706", "#a87a3a");
            rrect(pop.x + 97, pop.y + 57, Math.max(4, 168 * o.bgmVol), 18, 3, "#b07ad8");

            txt(`효과음 ${Math.round(o.sfxVol * 100)}%`, pop.x + 16, pop.y + 103, "#dfd8f0", 12);
            rrect(pop.x + 96, pop.y + 100, 170, 20, 3, "#0c0706", "#a87a3a");
            rrect(pop.x + 97, pop.y + 101, Math.max(4, 168 * o.sfxVol), 18, 3, "#4aa85a");

            btn("red", pop.x + 100, pop.y + 136, 100, 30);
            txt("닫기", pop.x + 150, pop.y + 145, "#fff", 12.5, "center", true);
        }

        // 칼자국 · 타격 섬광 · 물약/마법 고리
        const slashes = [];
        function drawSlashes() {
            for (const q of slashes) {
                const p = 1 - q.t; // 0 → 1
                ctx.save(); ctx.globalCompositeOperation = "lighter"; ctx.translate(q.x, q.y);
                if (q.kind === "ring") {
                    ctx.globalAlpha = q.t * 0.8; ctx.strokeStyle = q.col; ctx.lineWidth = 4 * q.t + 1;
                    ctx.beginPath(); ctx.ellipse(0, 50 - p * 90, 46, 14, 0, 0, Math.PI * 2); ctx.stroke();
                    ctx.beginPath(); ctx.ellipse(0, 62 - p * 60, 36, 11, 0, 0, Math.PI * 2); ctx.stroke();
                } else {
                    ctx.rotate(q.a); ctx.globalAlpha = Math.min(1, q.t * 1.6); ctx.fillStyle = q.col;
                    const R = q.big ? 62 : 44, a0 = -1.3 + p * 0.5, a1 = a0 + Math.min(1, p * 3) * 2.3;
                    ctx.beginPath(); ctx.arc(0, 0, R, a0, a1); ctx.arc(-R * 0.26, 0, R * 0.92, a1, a0, true); ctx.fill();
                    if (a1 - a0 > 0.5) { ctx.fillStyle = "#fff"; ctx.globalAlpha *= 0.6; ctx.beginPath(); ctx.arc(0, 0, R * 0.98, a0 + 0.2, a1 - 0.1); ctx.arc(-R * 0.13, 0, R * 0.93, a1 - 0.1, a0 + 0.2, true); ctx.fill(); }
                }
                ctx.restore();
            }
        }
        function burst(x, y, cols, n, sp) {
            for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = sp * (0.4 + Math.random()); particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.35 + Math.random() * 0.4, col: cols[i % cols.length] }); }
        }

        // 전투 이벤트 → 화면 투사체 / 데미지 플로팅 텍스트 / 효과음 변환
        // 방금 발동한 무기(반짝이는 것)를 찾아 날아가는 그림으로 씀
        function pickWeapon(f) {
            const ws = f.items.filter((u) => u.def.dmg);
            if (!ws.length) return null;
            return ws.reduce((a, b) => ((b.flash || 0) > (a.flash || 0) ? b : a)).itemId;
        }
        function flushBattleEvents() {
            if (!battle) return;
            const pPos = { x: SHOP_X + 126, y: SHOP_Y + 160 };
            const ePos = { x: SHOP_X + 368, y: SHOP_Y + 160 };
            while (battle.events.length) {
                const ev = battle.events.shift();
                if (ev.kind === "attack" || ev.kind === "crit") {
                    const from = ev.fromEnemy ? ePos : pPos;
                    const to = ev.fromEnemy ? pPos : ePos;
                    if (ev.fromEnemy) {
                        battle.eLunge = 1;
                        if (ev.kind === "crit" && Math.random() < 0.45) {
                            const cr = battle.foeLines.crit || [];
                            if (cr.length) battle.eSpeech = { text: cr[Math.floor(Math.random() * cr.length)], timer: 1.8 };
                        }
                    } else {
                        battle.pLunge = 1;
                        if (ev.kind === "crit" && Math.random() < 0.4) {
                            const pCrits = ["받아라! 일격필살!", "완벽한 타이밍!", "빈틈이 보였어!"];
                            battle.pSpeech = { text: pCrits[Math.floor(Math.random() * pCrits.length)], timer: 1.7 };
                        }
                    }
                    const wid = pickWeapon(ev.fromEnemy ? battle.enemy : battle.player), wt = wid ? ITEMS[wid].tags : [];
                    const isBow = /bow/.test(wid || ""), isMagic = wt.includes("magic") || wt.includes("fire");
                    projectiles.push({ x: from.x, y: from.y, tx: to.x, ty: to.y, t: 0, id: wid, spin: isBow ? 0 : 1, col: isMagic ? "#ff9a4a" : ev.kind === "crit" ? "#ffd66b" : "#ffe8c0" });
                    slashes.push({ x: to.x, y: to.y, t: 1.25, a: (Math.random() - 0.5) * 1.6 + (ev.fromEnemy ? Math.PI : 0), big: ev.kind === "crit", col: ev.kind === "crit" ? "#ffb82a" : isMagic ? "#ff6a2a" : "#bcd8ff" });
                    if (ev.kind === "crit") { battle.quake = 0.3; burst(to.x, to.y, ["#fff0a0", "#ffb02a", "#ff6a2a"], 14, 170); }
                    BpAudio.sfx(ev.kind === "crit" ? (wid === "thunder_maul" ? "thunder" : "crit") : isBow ? "arrow" : wt.includes("fire") ? "fire" : wt.includes("magic") ? "magic" : "slash");
                } else if (ev.kind === "hit") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    if (ev.toEnemy) battle.eShake = 0.22; else battle.pShake = 0.22;
                    burst(pos.x, pos.y, ev.dmg > 0 ? ["#ff5a4a", "#ffb08a"] : ["#8ac8ff", "#e8f6ff"], 5, 110);
                    if (ev.dmg > 0) floatTexts.push({ x: pos.x + (Math.random() - 0.5) * 28, y: pos.y - 26, vy: -36, life: 0.85, text: `-${ev.dmg}`, col: "#ff6b81" });
                    else if (ev.absorbed > 0) {
                        floatTexts.push({ x: pos.x + (Math.random() - 0.5) * 24, y: pos.y - 24, vy: -30, life: 0.75, text: `방어(${ev.absorbed})`, col: "#7cb8ff" });
                        BpAudio.sfx("block");
                    }
                } else if (ev.kind === "heal") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    floatTexts.push({ x: pos.x + (Math.random() - 0.5) * 24, y: pos.y - 28, vy: -32, life: 0.85, text: `+${ev.val}`, col: "#6fe39b" });
                    slashes.push({ kind: "ring", x: pos.x, y: pos.y, t: 1, col: "#5affa0" });
                    BpAudio.sfx("heal");
                } else if (ev.kind === "poison" || ev.kind === "poison_cast") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    if (ev.dmg) floatTexts.push({ x: pos.x, y: pos.y - 20, vy: -28, life: 0.8, text: `☠-${ev.dmg}`, col: "#a8ff66" });
                    BpAudio.sfx("poison");
                } else if (ev.kind === "chill_cast") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    floatTexts.push({ x: pos.x, y: pos.y - 22, vy: -26, life: 0.8, text: "❄냉기+", col: "#8ce8ff" });
                    slashes.push({ kind: "ring", x: pos.x, y: pos.y, t: 1, col: "#8ae8ff" });
                    BpAudio.sfx("chill");
                } else if (ev.kind === "potion" || ev.kind === "tactic" || ev.kind === "revive") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    floatTexts.push({ x: pos.x, y: pos.y - 36, vy: -26, life: 1.2, text: ev.text || "물약!", col: "#ffd66b" });
                    if (ev.kind === "tactic" || ev.kind === "revive") {
                        const spObj = { text: ev.text || "기적이 일어났다!", timer: 2.0 };
                        if (ev.toEnemy) battle.eSpeech = spObj; else battle.pSpeech = spObj;
                    }
                    slashes.push({ kind: "ring", x: pos.x, y: pos.y, t: 1.2, col: "#ffd66b" });
                    BpAudio.sfx(ev.kind === "revive" ? "relic" : ev.kind === "potion" ? "potion" : "tactic");
                } else if (ev.kind === "miss") {
                    const pos = ev.toEnemy ? ePos : pPos;
                    floatTexts.push({ x: pos.x, y: pos.y - 24, vy: -28, life: 0.7, text: "빗나감", col: "#e0d8c8" });
                    BpAudio.sfx("miss");
                } else if (ev.kind === "fatigue") {
                    floatTexts.push({ x: SHOP_X + SHOP_W / 2, y: SHOP_Y + 32, vy: -18, life: 0.8, text: `피로 -${ev.dmg}`, col: "#ff9e5e" });
                }
            }
        }

        // 메인 루프
        function frame(ts) {
            if (!running) return;
            const rawDt = lastTs ? Math.min(0.06, (ts - lastTs) / 1000) : 0.016;
            lastTs = ts;

            if (bannerTimer > 0) bannerTimer = Math.max(0, bannerTimer - rawDt);
            if (S.phase === "shop") {
                shopNpcTimer += rawDt;
                if (shopNpcTimer >= 6.5) {
                    shopNpcTimer = 0;
                    const pool = SHOP_NPCS[shopNpcIdx % SHOP_NPCS.length].idle;
                    shopNpcLine = pool[Math.floor(Math.random() * pool.length)];
                }
            }

            if (S.phase === "battle" && battle) {
                const mult = [1, 2, 4][S.speedIdx] || 1;
                // 화면 속도와 상관없이 1/60초씩 똑같이 나눠 계산
                battle.acc += rawDt * mult;
                while (battle.acc >= 1 / 60 && !battle.done) { battle.acc -= 1 / 60; stepCombat(battle, 1 / 60, battle.rng); }
                flushBattleEvents();
                battle.pShake = Math.max(0, battle.pShake - rawDt);
                battle.eShake = Math.max(0, battle.eShake - rawDt);
                battle.pLunge = Math.max(0, battle.pLunge - rawDt * 4.5);
                battle.eLunge = Math.max(0, battle.eLunge - rawDt * 4.5);
                if (battle.pSpeech && battle.pSpeech.timer > 0) battle.pSpeech.timer -= rawDt;
                if (battle.eSpeech && battle.eSpeech.timer > 0) battle.eSpeech.timer -= rawDt;
                const eArch = { lines: battle.foeLines };
                if (!battle.eLowSpoken && battle.enemy.hp > 0 && battle.enemy.hp <= battle.enemy.maxHp * 0.42 && eArch.lines.low.length) {
                    battle.eLowSpoken = true;
                    battle.eSpeech = { text: eArch.lines.low[0], timer: 2.5 };
                }
                if (!battle.pLowSpoken && battle.player.hp > 0 && battle.player.hp <= battle.player.maxHp * 0.4) {
                    battle.pLowSpoken = true;
                    battle.pSpeech = { text: "아직 끝나지 않았어!", timer: 2.4 };
                }
                if (battle.done) {
                    S.phase = "result";
                    if (battle.win) {
                        battle.pSpeech = { text: "승리는 내 것이다!", timer: 4.0 };
                        battle.eSpeech = { text: eArch.lines.lose[0] || "분하다…", timer: 4.0 };
                    } else {
                        battle.pSpeech = { text: "다음엔 꼭 이긴다!", timer: 4.0 };
                        battle.eSpeech = { text: eArch.lines.win[0] || "내 승리다!", timer: 4.0 };
                    }
                    BpAudio.sfx(battle.win ? "round_win" : "round_lose");
                }
            }

            // 이펙트 갱신
            for (let i = projectiles.length - 1; i >= 0; i--) {
                projectiles[i].t += rawDt * 5;
                if (projectiles[i].t >= 1) projectiles.splice(i, 1);
            }
            for (let i = slashes.length - 1; i >= 0; i--) { slashes[i].t -= rawDt * 4; if (slashes[i].t <= 0) slashes.splice(i, 1); }
            if (battle && battle.quake > 0) battle.quake = Math.max(0, battle.quake - rawDt);
            for (let i = floatTexts.length - 1; i >= 0; i--) {
                const ft = floatTexts[i];
                ft.y += ft.vy * rawDt; ft.life -= rawDt;
                if (ft.life <= 0) floatTexts.splice(i, 1);
            }
            for (let i = particles.length - 1; i >= 0; i--) {
                const pt = particles[i];
                pt.x += pt.vx * rawDt; pt.y += pt.vy * rawDt; pt.vy += 320 * rawDt; pt.life -= rawDt;
                if (pt.life <= 0) particles.splice(i, 1);
            }

            // 배경: 성의 큰 홀 (상점·전투에서는 어둡게)
            uiT = ts / 1000;
            ctx.fillStyle = "#17100c";
            ctx.fillRect(0, 0, W, H);
            const open = S.phase === "select" || S.phase === "gameover";
            if (cover("bg_hall", 0, 0, W, H, open ? "#0a060540" : "#0a0605a0")) {
                const fl = (open ? 0.2 : 0.09) + Math.sin(uiT * 9) * 0.03 + Math.sin(uiT * 15.7) * 0.03;
                glow(118, 285, 150, "#ff8a3a", fl); glow(842, 285, 150, "#ff8a3a", fl); if (open) glow(480, 120, 260, "#ffb050", fl * 0.7);
                motes(0, 60, W, H - 60, uiT, "#ffc070", 26);
            }

            updateCursor();
            syncNick();
            drawTopBar();

            if (S.phase === "select") {
                drawSelectScreen();
            } else if (S.phase === "relic") {
                withPeek(() => drawBackpackGrid(ts / 1000));
                drawTrayAndTooltip(); ink = false;
                drawRelicScreen();
            } else {
                withPeek(() => drawBackpackGrid(ts / 1000));
                if (S.phase === "shop") drawShopPanel();
                else if (S.phase === "duelwait") drawDuelWait();
                else if (S.phase === "battle" || S.phase === "result") drawBattleStage();
                drawTrayAndTooltip(); ink = false;
                if (S.phase === "shop") drawRotateHint();

                // 드래그 중인 아이템 마우스 커서 위 렌더링 (폰 세로 화면은 웹 껍데기가 손가락 위치에 그림)
                if (drag && !(typeof GameHub !== "undefined" && GameHub.portrait)) {
                    const ic = getCachedIcon(drag.itemId, drag.rot);
                    if (ic) {
                        ctx.save();
                        ctx.globalAlpha = 0.92;
                        ctx.drawImage(ic, mouse.x - ic.lw / 2, mouse.y - ic.lh / 2, ic.lw, ic.lh);
                        ctx.restore();
                    }
                }

                // 투사체 / 파티클 / 플로팅 숫자
                for (const pr of projectiles) {
                    const px = pr.x + (pr.tx - pr.x) * pr.t;
                    const py = pr.y + (pr.ty - pr.y) * pr.t - Math.sin(pr.t * Math.PI) * 24;
                    glow(px, py, 26, pr.col, 0.6);
                    const pic = pr.id && getTrimmedIcon(pr.id);
                    if (pic) {
                        const k = 44 / Math.max(pic.lw, pic.lh);
                        ctx.save(); ctx.translate(px, py); if (pr.tx < pr.x) ctx.scale(-1, 1); ctx.rotate(pr.spin ? pr.t * 9 : 0.5);
                        ctx.drawImage(pic, -pic.lw * k / 2, -pic.lh * k / 2, pic.lw * k, pic.lh * k); ctx.restore();
                    } else { ctx.fillStyle = pr.col; ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill(); }
                }
                for (const pt of particles) {
                    ctx.fillStyle = pt.col;
                    ctx.globalAlpha = Math.min(1, pt.life * 3); ctx.fillRect(pt.x, pt.y, 3, 3); ctx.globalAlpha = 1;
                }
                for (const ft of floatTexts) {
                    ctx.globalAlpha = Math.min(1, ft.life * 2.5); txt(ft.text, ft.x, ft.y, ft.col, 16, "center", true); ctx.globalAlpha = 1;
                }

                if (S.phase === "gameover") { if (D) drawDuelOver(); else drawGameOver(); }
            }

            drawDuelBar();

            // 상단 알림 배너
            if (bannerTimer > 0 && bannerText) {
                const bw = Math.min(620, bannerText.length * 14 + 40);
                const by = S.phase === "relic" ? 500 : 404; // 유물 카드 설명을 가리지 않게
                rrect((W - bw) / 2, by, bw, 21, 5, "#f0dcaef5", "#8a5a20", 1.6);
                fit(bannerText, W / 2, by + 3, "#2a1a10", 12, "center", true, bw - 16);
            }

            drawVolumeModal();
            drawCodexModal();
            raf = requestAnimationFrame(frame);
        }

        if (restoreDuel()) { /* 친구 대전 복귀 */ }
        else if (resumeSolo()) flashBanner(`저장된 여정(라운드 ${S.round} · ${S.wins}승)을 이어서 진행합니다!`, 2.5);
        else BpAudio.playBgm("title_bgm");
        const onHide = () => { if (D) { cancelDrag(); keepDuel(); } };
        window.addEventListener("pagehide", onHide);
        document.addEventListener("visibilitychange", showTitle);
        const invite = typeof GameHub !== "undefined" && GameHub.web && /[?&]room=(\d{6})\b/.exec(location.search); // 초대 링크로 들어옴
        if (invite) { history.replaceState(null, "", location.pathname); if (!D) openLobby("duel", invite[1]); }
        raf = requestAnimationFrame(frame);

        return {
            stop() {
                running = false;
                cancelAnimationFrame(raf);
                BpAudio.stopBgm();
                leaveDuel(); closeLobby();
                window.removeEventListener("pagehide", onHide);
                document.removeEventListener("visibilitychange", showTitle);
                if (nickEl) { nickEl.remove(); nickEl = null; }
                if (fitRo) fitRo.disconnect();
                canvas.removeEventListener("mousedown", onMouseDown);
                canvas.removeEventListener("wheel", onWheel);
                canvas.removeEventListener("mousemove", onMouseMove);
                window.removeEventListener("mouseup", onMouseUp);
            },
            key: onKey,
            unlock: () => BpAudio.sync(), // 폰: 손가락을 뗄 때 소리 켜기
            // 폰 세로 화면에서 화면 조각을 다시 배치할 때 쓰는 상태
            view: () => ({ phase: S.phase, duel: !!D, undo: undoStack.length > 0, bagOnly: bagOnlyMode, speed: S.speedIdx | 0,
                tactic: S.phase === "battle" && battle && !battle.done && !battle.duel && !battle.player.tacticUsed ? (CLASSES.find((c) => c.id === S.classId) || CLASSES[0]).tactic.name : "", modal: showCodexModal ? "codex" : showVolModal ? "vol" : "", canRotate: !!drag || !!rotTarget(), drag: drag ? getCachedIcon(drag.itemId, drag.rot) : null }),
            inDuel: () => !!D,
            quitDuel,
            buttons: [
                { label: "친구 대전", title: "방 번호로 친구와 겨루기", key: "__duel" },
                { label: "도감·조합(K)", title: "K", key: "k" },
                { label: "새 모험", title: "직업 다시 고르기", key: "__new" },
            ],
        };
    }

    // ----------------------------------------------------------------
    // 10. 자동 검사 · 시뮬레이션 검토용 헤드리스 API 노출 (window.__BackpackEngine)
    // ----------------------------------------------------------------
    if (typeof window !== "undefined") {
        window.__BackpackEngine = {
            ITEMS, RECIPES, CLASSES, RARITY, TAG_INFO, SHOP_NPCS, ENEMY_ROSTER,
            getRotShape, checkPlacement, evalStars, findCraftPairs,
            createFighter, stepCombat, useTactic, unpackBuild, packList, generateEnemyBuild, rollShopSlot, makeSeededRng,
        };
    }

    if (typeof window !== "undefined" && window.GameHub && GameHub.register) {
        GameHub.register({
            id: "backpack",
            name: "배낭 결투단",
            group: "보드 · 카드",
            keepOnEsc: true,
            desc: "4직업·전직 유물·24종 조합 배낭 오토배틀러!",
            help: [
                "【목표】 4명의 모험가(숲지기·연금술사·화염술사·강철전사) 중 하나를 골라 배낭을 넓히고 장비를 배치해 10승(서바이벌 15승)에 도전하세요! [오늘의 도전]을 켜면 그날의 고정 시드로 공정한 빌드를 겨룰 수 있습니다.",
                "【조작】 마우스 드래그: 구매 · 배치 · 판매 · 제련  |  아이템의 ⟳ 단추 · 우클릭 · 휠 · R: 회전  |  Z: 되돌리기  |  Tab: 가방만 이동  |  D: 새로고침  |  K: 조합식 사전 & 도감  |  Space: 결투 시작 / 전술 스킬 / 다음 라운드",
                "【별(★) 시너지 · 조합 · 5라운드 유물】 아이템의 별 위치에 조건에 맞는 장비를 두면 강화되며, 조합 재료가 맞닿으면 황금 실선(✦조합!)이 생기고 다음 라운드에 상위 장비로 합체됩니다. 5라운드에는 전용 전설 유물을 무료로 선택합니다!",
                "【운 보정 & 미터기】 상점의 [희망 태그 집중]과 [⚒ 제련 모루]로 원하는 빌드를 완성하고, 전투 중 우측 하단 미터기에서 각 장비의 딜·방어·회복 기여도를 확인하세요.",
                "【사람과 겨루기】 온라인 결투: 같은 라운드에서 다른 사람이 만든 배낭과 싸웁니다. 전투를 시작할 때 내 닉네임·직업·배낭이 올라갑니다.  |  친구 대전: 방을 만들어 6자리 번호나 초대 링크를 친구에게 알려 주세요. 상점 물건은 두 사람이 같고, 전술은 체력이 55% 이하가 되면 자동으로 나갑니다. 5승을 먼저 하면 이깁니다. 새로 고침해도 같은 창에서 4분 안에 열면 대전으로 돌아옵니다.",
                "【온라인 순위】 모험이 끝나면 닉네임을 적고 [순위에 올리기]를 누르세요. 닉네임·점수·직업·승수·라운드·남은 목숨만 순위에 올라가며, 누르지 않으면 순위에 올라가지 않습니다. 순위는 도감(K)의 [온라인 순위]에서도 볼 수 있습니다. 인터넷이 없어도 게임은 그대로 됩니다.",
            ].join("\n\n"),
            icon(ctx, s) {
                ctx.fillStyle = "#252136"; ctx.fillRect(0, 0, s, s);
                ctx.fillStyle = "#a87956"; ctx.fillRect(10, 12, 28, 28);
                ctx.fillStyle = "#78533a"; ctx.fillRect(12, 14, 24, 24);
                ctx.fillStyle = "#a87956"; ctx.fillRect(18, 8, 12, 5);
                ctx.fillStyle = "#ffd66b"; ctx.fillRect(21, 23, 6, 6);
                ctx.fillStyle = "#6eb8ff"; ctx.fillRect(29, 10, 5, 16);
                ctx.fillStyle = "#ffd66b"; ctx.fillRect(27, 24, 9, 3);
            },
            start(api) {
                const inst = startGame(api);
                const origKey = inst.key;
                inst.key = (e) => {
                    if (e.key === "__new" && inst.inDuel()) { if (confirm("친구 대전에서 나갈까요? 상대의 승리가 됩니다.")) inst.quitDuel(); return; }
                    if (e.key === "__new") {
                        if (confirm("현재 진행 중인 배낭 여정을 마치고 새 직업을 선택할까요?")) {
                            try { localStorage.removeItem(SAVE_KEY); } catch { /* 무시 */ }
                            GameHub.open("backpack");
                        }
                        return;
                    }
                    origKey(e);
                };
                return inst;
            },
        });
    }
})();
