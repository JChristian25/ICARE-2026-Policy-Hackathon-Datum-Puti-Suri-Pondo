//! Original vector vignettes. The town and residents depict an illustrative
//! scenario and have no geographical connection to the review records.

use std::f32::consts::TAU;

use fframes::{Svgr, svgr};

use crate::{FONT, PAPER, arrive, ease};

mod threshold;

const WIDE_IN: f32 = 2.30;
const HOME_IN: f32 = 5.25;
const STREET_IN: f32 = 9.65;
pub const QUEUE_IN: f32 = 15.50;
const WALK_DURATION: f32 = QUEUE_IN - STREET_IN;

pub fn storm(t: f32) -> Svgr<'static> {
    let shot = if t < WIDE_IN {
        threshold::flooded_doorway(t)
    } else if t < HOME_IN {
        let local = t - WIDE_IN;
        svgr!(<g>
            {city(local)}
            <text x="98" y="245" font-family={FONT} font-size="104" font-weight="700" letter-spacing="-4.8"
                fill={PAPER} opacity={arrive(local, 0.02, 0.39)}>"Was the city ready?"</text>
        </g>)
    } else if t < STREET_IN {
        pack_bag((t - HOME_IN) * 1.34)
    } else {
        street(t - STREET_IN, false)
    };
    svgr!(<g>{shot}{scenario_mark()}</g>)
}

pub fn shelter_return(t: f32) -> Svgr<'static> {
    svgr!(<g>{street(t, true)}{scenario_mark()}</g>)
}

fn scenario_mark() -> Svgr<'static> {
    svgr!(<g>
        <rect x="100" y="59" width="396" height="52" rx="2" fill="#101010" opacity="0.91" />
        <text x="124" y="93" fill="#e6e6e3" font-family={FONT} font-weight="600" letter-spacing="2.7"
            font-size="24">"ILLUSTRATED SCENARIO"</text>
    </g>)
}

fn city(t: f32) -> Svgr<'static> {
    let drift = 44. * ease(t, 0., 2.95);
    let city_camera = format!("translate({} {}) scale(1.05)", -drift, -t * 5.);
    let cloud_camera = format!("translate({} 0)", t * 33.);
    let flash = arrive(t, 0.10, 0.18) * (1. - ease(t, 0.18, 0.47));
    let splash = 0.21 * flash;
    let rise = 45. + 65. * ease(t, 0.10, 2.75);
    let foreground = format!("translate(0 {})", -rise);
    svgr!(<g>
        <defs>
            <linearGradient id="rain-sky" x1="0%" x2="68%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#101111" />
                <stop offset="0.68" stop-color="#343434" />
                <stop offset="1" stop-color="#848480" />
            </linearGradient>
            <radialGradient id="wide-light" cx="71%" cy="37%" r="84%">
                <stop offset="0" stop-color="#b2b2a9" stop-opacity="0.21" />
                <stop offset="1" stop-color="#222222" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="river-wide" x1="0%" x2="6%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#4c4c49" />
                <stop offset="1" stop-color="#242423" />
            </linearGradient>
        </defs>
        <rect width="1920" height="1080" fill="url(#rain-sky)" />
        <rect width="1920" height="1080" fill="url(#wide-light)" />
        <g transform={cloud_camera}>
            <path d="M-240 159Q-35 17 225 95Q463 139 640 98Q793 52 899 77Q1057 19 1255 54Q1438 4 1884 93L2060 188Q1671 151 1561 180Q1451 215 1234 179Q1000 151 827 205Q553 273 377 217Q150 163 -240 270Z"
                fill="#181919" opacity="0.75" />
            <path d="M-220 304Q96 204 386 293Q475 311 630 284Q764 257 967 310Q1104 345 1513 249Q1780 182 2221 268Q1864 291 1675 344Q1388 422 1079 393Q766 359 612 380Q416 398 234 365Q2 323 -220 383Z"
                fill="#252526" opacity="0.8" />
        </g>
        <g opacity={flash}>
            <path d="M1512 0L1450 93L1490 89L1405 201L1419 146L1367 175L1425 71L1388 87L1442 0Z"
                fill="#d9dcda" opacity="0.72" />
            <path d="M1440 115L1389 144L1347 200M1491 39L1534 64L1547 97"
                stroke="#babfbd" opacity="0.56" stroke-width="3" fill="none" />
        </g>
        <g transform={city_camera}>
            <path d="M-90 632L45 555L250 544L423 465L576 516L818 436L1013 523L1133 480L1270 439L1488 499L1670 435L2010 529V750H-90Z"
                fill="#555554" />
            <path d="M-80 678Q231 552 427 599Q655 520 882 584Q1149 528 1312 590Q1580 470 2040 560V750H-80Z"
                fill="#444445" />
            {skyline(-56., 649., 1.0, "#393a39", false)}
            {skyline(250., 725., 1.12, "#262727", true)}
            <path d="M0 708Q303 676 544 719Q934 702 1210 690Q1502 665 1810 705L2010 746V858H0Z" fill="#202020" />
            {house(2., 555., 0.72, false)}
            {house(249., 594., 0.62, false)}
            {house(433., 563., 0.8, true)}
            {house(687., 578., 0.79, false)}
            {house(942., 544., 0.85, true)}
            {house(1235., 579., 0.7, false)}
            {house(1452., 537., 0.95, false)}
            {house(1721., 574., 0.76, true)}
            <path d="M-30 594Q271 632 665 529Q853 581 1192 516Q1466 588 1867 492" fill="none" stroke="#232323" stroke-width="4" />
            <path d="M125 568V783 M660 505V743 M1191 491V763 M1856 471V774"
                fill="none" stroke="#212222" stroke-width="9" />
            <g transform={foreground}>
                <path d="M-160 815Q124 774 410 820Q632 858 891 822Q1216 784 1468 815Q1643 849 2050 796V1150H-160Z"
                    fill="url(#river-wide)" />
                <path d="M-30 808Q189 812 348 809T697 833T1034 827T1498 815T1958 810"
                    stroke="#c5c7bd" stroke-width="3" opacity="0.32" fill="none" />
                {water_lines(t, 826., 12, 22.)}
                {window_ripples(t, 560., 857., 115.)}
                {window_ripples(t + 0.6, 1070., 858., 135.)}
                {window_ripples(t + 1.1, 1870., 852., 130.)}
            </g>
            {palm(-28., 658., 1.35, t, "#151616")}
            {palm(1865., 675., 1.45, t + 0.7, "#171817")}
        </g>
        <rect width="1920" height="1080" fill="#adada7" opacity={splash} />
        {rain(t, 124, 0.51, 1.25)}
        {rain(t, 48, 0.46, 2.16)}
        {caption_shade()}
    </g>)
}

fn skyline(x: f32, y: f32, scale: f32, tone: &'static str, detailed: bool) -> Svgr<'static> {
    let shapes = [
        (0., 82., 97.),
        (92., 122., 156.),
        (220., 70., 127.),
        (292., 124., 211.),
        (420., 98., 162.),
        (528., 74., 188.),
        (608., 108., 114.),
        (721., 132., 201.),
        (859., 80., 151.),
        (945., 71., 177.),
        (1025., 90., 260.),
        (1121., 101., 200.),
        (1230., 110., 153.),
        (1346., 69., 104.),
        (1419., 102., 190.),
        (1527., 96., 228.),
        (1630., 91., 165.),
        (1728., 145., 214.),
        (1879., 119., 106.),
    ];
    let silhouette = shapes.into_iter().enumerate().map(|(i, (x, w, h))| {
        let storeys = (h / 26.) as usize;
        let windows: Vec<_> = (0..storeys)
            .flat_map(|row| (0..3).map(move |col| (row, col)))
            .filter(|(row, col)| ((row * 9 + col * 13 + i * 17) % 10) < 5)
            .map(|(row, col)| {
                let wx = x + 13. + col as f32 * (w - 15.) / 3.;
                let wy = -h + 14. + row as f32 * 26.;
                let shine = if detailed { "#777771" } else { "#4a4a48" };
                svgr!(<rect x={wx} y={wy} width="9" height="13" fill={shine} opacity="0.57" />)
            }).collect();
        svgr!(<g>
            <rect x={x} y={-h} width={w} height={h} fill={tone} />
            <rect x={x + w * 0.72} y={-h} width={w * 0.28} height={h} fill="#171717" opacity="0.21" />
            {windows}
        </g>)
    }).collect::<Vec<_>>();
    let transform = format!("translate({x} {y}) scale({scale})");
    svgr!(<g transform={transform}>{silhouette}</g>)
}

fn house(x: f32, y: f32, scale: f32, lit: bool) -> Svgr<'static> {
    let transform = format!("translate({x} {y}) scale({scale})");
    let window = if lit { "#aaa99e" } else { "#666663" };
    svgr!(<g transform={transform}>
        <path d="M15 112L119 34L287 90V284L116 311L15 271Z" fill="#3b3c3b" />
        <path d="M116 111L287 90V284L116 311Z" fill="#535450" />
        <path d="M-8 118L113 17L211 70L121 137L15 135Z" fill="#252725" />
        <path d="M113 17L235 3L308 93L121 137L170 89Z" fill="#454542" />
        <path d="M113 17L235 3L308 93M121 137L308 93" fill="none" stroke="#a1a09a" stroke-width="3" />
        <path d="M136 19L210 108M158 16L235 102M182 13L260 97M210 9L282 92"
            fill="none" stroke="#797975" stroke-width="2" opacity="0.43" />
        <path d="M143 165L185 158V198L143 205Z M208 154L258 146V189L208 196Z" fill={window} />
        <path d="M161 159V202M232 149V193M144 184L185 177M207 175L258 167"
            stroke="#333431" stroke-width="4" />
        <path d="M49 156L87 174V213L49 197Z" fill="#252625" />
        <path d="M210 223L253 214V290L210 296Z" fill="#202122" />
        <path d="M119 219L288 192M117 232L286 207M117 240L286 215M117 251L286 225M118 267L286 241M15 258L116 297"
            fill="none" stroke="#9b9a91" stroke-width="2" opacity="0.32" />
        <path d="M228 217L227 287"
            fill="none" stroke="#b0aa9b" stroke-width="2" opacity="0.38" />
    </g>)
}

fn palm(x: f32, y: f32, scale: f32, t: f32, tone: &'static str) -> Svgr<'static> {
    let lean = 3.4 * (t * 2.7).sin();
    let transform = format!("translate({x} {y}) scale({scale})");
    let canopy = format!("rotate({lean} 34 -180)");
    svgr!(<g transform={transform}>
        <path d="M-13 40Q7 -78 28 -185L39 -183Q23 -89 7 44Z" fill={tone} />
        <g transform={canopy} fill={tone}>
            <path d="M34 -185Q-1 -252 -91 -258Q-139 -256 -154 -235Q-49 -257 34 -185Z" />
            <path d="M34 -186Q-37 -213 -108 -187Q-148 -175 -166 -141Q-75 -197 34 -186Z" />
            <path d="M34 -186Q-28 -180 -56 -139Q-77 -108 -79 -83Q-35 -154 34 -186Z" />
            <path d="M34 -188Q47 -242 100 -263Q134 -274 165 -267Q75 -245 34 -188Z" />
            <path d="M34 -186Q109 -236 178 -198Q209 -176 220 -151Q130 -210 34 -186Z" />
            <path d="M34 -186Q103 -190 135 -138Q150 -114 152 -93Q99 -159 34 -186Z" />
        </g>
    </g>)
}

fn street(t: f32, return_visit: bool) -> Svgr<'static> {
    let sunrise = if return_visit { "#777774" } else { "#414343" };
    let walk = if return_visit {
        0.56 + 0.44 * ease(t, 0., 5.5)
    } else {
        0.04 + 0.58 * ease(t, 0.03, WALK_DURATION)
    };
    let depth = 1.0 - 0.36 * walk;
    let pan = ease(t, 0., if return_visit { 5.8 } else { WALK_DURATION });
    let push = if return_visit {
        0.47 + 0.48 * pan
    } else {
        ease(t, 0.76, WALK_DURATION)
    };
    let camera = if return_visit {
        format!(
            "translate({} {}) scale({})",
            -58. * pan - 100. * push,
            -12. * pan - 58. * push,
            1.02 + 0.075 * push,
        )
    } else {
        format!(
            "translate({} {}) scale({})",
            -58. * pan - 144. * push,
            -12. * pan - 84. * push,
            1.025 + 0.113 * push,
        )
    };
    let people_x = 495. + 890. * walk;
    let people_y = 884. - 84. * walk;
    let gust = if return_visit { 0.32 } else { 0.9 };
    let window_light = 0.72 + 0.17 * (t * 2.3).sin();
    let glow_on_path = 0.13 + walk * 0.10;
    let rise = if return_visit {
        8.
    } else {
        52. * ease(t, 0.5, 5.4)
    };
    let water = format!("translate(0 {})", -rise);
    let ambience = if return_visit {
        0.34 * (1. - ease(t, 0.32, 5.6))
    } else {
        0.84
    };
    svgr!(<g>
        <defs>
            <linearGradient id="street-sky" x1="0%" x2="78%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#161717" />
                <stop offset="1" stop-color={sunrise} />
            </linearGradient>
            <linearGradient id="street-water" x1="38%" x2="64%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#656562" />
                <stop offset="0.54" stop-color="#494948" />
                <stop offset="1" stop-color="#222322" />
            </linearGradient>
            <linearGradient id="footpath-wet" x1="12%" x2="80%" y1="100%" y2="0%">
                <stop offset="0" stop-color="#292a28" />
                <stop offset="1" stop-color="#70716a" />
            </linearGradient>
            <linearGradient id="door-light" x1="47%" x2="57%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#eeece1" />
                <stop offset="1" stop-color="#84847a" />
            </linearGradient>
            <linearGradient id="path-lantern" x1="75%" y1="30%" x2="45%" y2="100%">
                <stop offset="0" stop-color="#e7e3d2" stop-opacity="0.61" />
                <stop offset="1" stop-color="#d6d5c6" stop-opacity="0" />
            </linearGradient>
            <radialGradient id="door-halo">
                <stop offset="0" stop-color="#e1dfd3" stop-opacity="0.38" />
                <stop offset="1" stop-color="#e1dfd3" stop-opacity="0" />
            </radialGradient>
        </defs>
        <rect width="1920" height="1080" fill="url(#street-sky)" />
        <g transform={camera}>
            <path d="M-25 404Q218 286 610 361Q965 239 1204 370Q1444 299 1985 366V678H-25Z" fill="#565754" opacity="0.5" />
            {skyline(-122., 638., 1.02, "#373836", true)}
            {house(-125., 436., 1.38, true)}
            {house(208., 483., 1.10, false)}
            {house(505., 434., 1.18, true)}
            {house(814., 485., 0.92, false)}
            {house(1020., 485., 0.78, false)}
            {palm(823., 695., 1.03, t, "#212221")}
            <path d="M-95 493Q222 561 486 433Q739 503 999 432Q1075 466 1138 424" fill="none" stroke="#202120" stroke-width="4" />
            <path d="M482 418V802 M999 429V771 M1138 416V755" fill="none" stroke="#232423" stroke-width="10" />
            <g transform={water}>
                <path d="M-90 745Q255 671 500 731Q724 752 1003 691Q1383 634 1970 738V1110H-90Z"
                    fill="url(#street-water)" />
                {water_lines(t + 1., 736., 10, 20.)}
                {window_ripples(t, 199., 786., 118.)}
                {window_ripples(t + 0.8, 676., 795., 142.)}
                {window_ripples(t + 0.4, 1714., 805., 110.)}
                <path d="M89 765L341 746L398 760L162 780Z M574 748L765 724L826 741L628 765Z"
                    fill="#bebcb0" opacity="0.13" />
            </g>
            {shelter()}
            <path d="M-55 986L1320 743L1745 749L562 1090H-55Z" fill="url(#footpath-wet)" />
            <path d="M-34 984L1313 743L1749 750" fill="none" stroke="#999990" stroke-width="7" />
            <path d="M-10 1018L1175 799M82 1096L1282 821Z" fill="none" stroke="#c4c1b3" stroke-width="4" opacity="0.32" />
            <path d="M1026 929L1471 783L1547 780L1504 853L1261 952Z" fill="url(#path-lantern)" opacity={glow_on_path * 3.0} />
            <path d="M1147 898L1434 815 M1280 904L1481 845 M1409 859L1498 824"
                stroke="#e5dbbd" stroke-width="3" fill="none" opacity={glow_on_path} />
            <ellipse cx="1506" cy="761" rx="93" ry="151" fill="url(#door-halo)" opacity={window_light} />
            <path d="M229 921L273 913M358 897L438 881M839 987L939 955M1029 837L1145 809"
                fill="none" stroke="#c6c4b6" stroke-width="5" opacity="0.35" />
            {resident(people_x - 260. * depth, people_y + 13. * depth, 0.85 * depth, t + 0.45, "#30322f", !return_visit, 0.9)}
            {resident(people_x, people_y, 1.12 * depth, t, "#777870", !return_visit, 1.0)}
            {resident(people_x + 118. * depth, people_y + 4. * depth, 0.78 * depth, t + 0.22, "#b0afa2", false, 1.24)}
            <path d="M-100 1051Q295 955 440 1009Q656 1030 893 991Q1061 987 1242 953Q1573 907 1990 985V1100H-100Z"
                fill="#212221" />
            <path d="M-40 1061Q360 982 477 1043Q694 1065 915 1007Q1049 1009 1183 985Q1426 938 1544 961"
                fill="none" stroke="#73736e" stroke-width="3" opacity="0.62" />
        </g>
        {rain(t, 133, 0.45 * ambience, 1.2 + gust)}
        {rain(t + 0.12, 36, 0.42 * ambience, 2.8)}
        {caption_shade()}
    </g>)
}

fn shelter() -> Svgr<'static> {
    svgr!(<g>
        <path d="M1167 529L1396 355L1786 432L1904 541V770L1416 801L1167 724Z" fill="#696a63" />
        <path d="M1415 515L1904 541V770L1416 801Z" fill="#4a4b46" />
        <path d="M1167 529L1396 355L1416 513V800L1167 724Z" fill="#5d5e56" />
        <path d="M1129 531L1371 328L1727 361L1954 550L1414 530L1167 555Z" fill="#282927" />
        <path d="M1129 531L1371 328L1414 530L1167 555Z" fill="#383936" />
        <path d="M1370 331L1414 529H1948L1727 361Z" fill="#4b4c47" />
        <path d="M1430 339L1470 531M1500 347L1551 535M1577 352L1655 537M1651 357L1785 541"
            fill="none" stroke="#888981" stroke-width="2" opacity="0.55" />
        <path d="M1128 531L1371 328L1727 361L1954 550" fill="none" stroke="#b4b3a4" stroke-width="4" />
        <rect x="1447" y="542" width="423" height="54" fill="#bfbeb3" />
        <text x="1658" y="578" text-anchor="middle" font-family={FONT} font-size="27" font-weight="700"
            letter-spacing="2.6" fill="#242424">"EVACUATION CENTER"</text>
        <ellipse cx="1508" cy="702" rx="235" ry="178" fill="url(#door-halo)" />
        <path d="M1455 616H1560V784L1455 791Z" fill="url(#door-light)" stroke="#292a27" stroke-width="7" />
        <path d="M1610 642H1697V691H1610Z M1741 643H1824V688H1741Z" fill="#b7b6a7" stroke="#393a36" stroke-width="7" />
        <path d="M1654 642V688 M1782 642V688 M1610 667H1697 M1741 666H1824"
            fill="none" stroke="#55564e" stroke-width="4" />
        <path d="M1168 581L1408 543M1176 662L1412 700M1581 626L1582 756M1876 581L1879 749"
            stroke="#c0b9a6" opacity="0.17" stroke-width="3" fill="none" />
        <path d="M1280 556L1344 542V647L1280 655Z" fill="#858578" stroke="#43443f" stroke-width="5" />
        <path d="M1452 786L1562 781L1570 795L1452 799Z" fill="#a3a193" />
        <path d="M1518 672Q1519 660 1526 663Q1537 665 1535 682L1536 691Q1552 705 1546 746L1549 780H1516L1513 751L1505 742L1513 696L1522 687Z"
            fill="#343630" opacity="0.63" />
        <path d="M1501 622V784M1458 708L1556 705" fill="none" stroke="#969587" stroke-width="2" opacity="0.57" />
    </g>)
}

fn resident(
    x: f32,
    y: f32,
    scale: f32,
    t: f32,
    coat: &'static str,
    umbrella: bool,
    cadence: f32,
) -> Svgr<'static> {
    let gait = t * TAU * cadence * 1.48;
    let sway = 2.6 * (gait * 2.).cos();
    let lean = 2.6 + 1.2 * gait.sin();
    let shadow_transform = format!("translate({x} {}) scale({scale}) rotate(-10)", y + 5.);
    let transform = format!("translate({x} {}) scale({scale}) rotate({lean})", y + sway);
    let far = walking_leg(gait + std::f32::consts::PI, -10., "#202120");
    let near = walking_leg(gait, 5., "#353630");
    let arm = 12.0 * gait.sin();
    let hand_x = 46. + 3. * gait.sin();
    let hand_y = -114. + 2. * gait.cos();
    let umbrella_arm = format!("M14 -132Q28 -113 {hand_x} {hand_y}");
    let free_arm = format!("M4 -131Q{} -106 {} -82", 6. + arm * 0.35, 10. + arm * 0.9);
    let arm_group = if umbrella {
        let tilt = -8. + (t * 2.8).sin() * 6.;
        let umbrella_transform = format!("translate({hand_x} {hand_y}) rotate({tilt})");
        svgr!(<g>
            <path d={umbrella_arm} fill="none" stroke={coat} stroke-width="14" stroke-linecap="round" />
            <g transform={umbrella_transform}>
                <path d="M0 10V-142" stroke="#d1cfc0" stroke-width="3" stroke-linecap="round" />
                <path d="M0 10Q0 18 -7 16" fill="none" stroke="#8c8a7d" stroke-width="2.6" stroke-linecap="round" />
                <path d="M-121 -111Q-90 -178 0 -181Q65 -177 118 -116Q92 -129 61 -116Q35 -129 -1 -115Q-34 -125 -61 -110Q-92 -122 -121 -111Z"
                    fill="#242523" stroke="#98988d" stroke-width="3" />
                <path d="M-90 -135Q-41 -160 1 -182Q31 -170 59 -123M-61 -112Q-42 -164 1 -182"
                    fill="none" stroke="#b9b7a6" stroke-width="2" opacity="0.46" />
            </g>
            <circle cx={hand_x} cy={hand_y} r="6.5" fill="#bfbcaa" stroke="#3c3d37" stroke-width="1.5" />
        </g>)
    } else {
        svgr!(<g>
            <path d={free_arm} fill="none" stroke={coat} stroke-width="13" stroke-linecap="round" />
            <circle cx={10. + arm * 0.9} cy="-82" r="5.5" fill="#bfbcaa" stroke="#3c3d37" stroke-width="1.3" />
        </g>)
    };
    svgr!(<g>
        <g transform={shadow_transform}>
            <ellipse cx="0" cy="4" rx="46" ry="7" fill="#171817" opacity="0.45" />
        </g>
        <g transform={transform}>
            {far}{near}
            <path d="M-37 -139Q-51 -123 -48 -93L-34 -81L-16 -93L-20 -146Z" fill="#292a27" />
            <path d="M-26 -142Q-6 -158 19 -145L34 -115L35 -62Q16 -55 -8 -57L-36 -63L-33 -113Z"
                fill={coat} stroke="#242523" stroke-width="3" />
            <path d="M-27 -139Q-35 -113 -31 -66L-22 -65Q-27 -92 -16 -142Z" fill="#ded8c4" opacity="0.24" />
            <path d="M16 -120Q4 -92 -14 -72" fill="none" stroke="#282a25" stroke-width="5" opacity="0.72" />
            <path d="M-16 -143L0 -125L14 -143M1 -124V-66" fill="none" stroke="#b7b6a9" stroke-width="2" opacity="0.53" />
            <path d="M-25 -161Q-28 -188 -11 -201Q7 -215 24 -198Q32 -184 28 -171L20 -154Q-6 -147 -25 -161Z"
                fill={coat} stroke="#242523" stroke-width="3" />
            <path d="M7 -194Q20 -190 23 -180L30 -174L22 -171L19 -161Q11 -153 4 -158L4 -178Z" fill="#c5c2b0" />
            <path d="M13 -178L21 -179M15 -165L21 -165" stroke="#605b4d" stroke-width="1.6" fill="none" />
            {arm_group}
        </g>
    </g>)
}

fn walking_leg(phase: f32, hip: f32, shade: &'static str) -> Svgr<'static> {
    let foot = hip + phase.sin() * 31.;
    let lift = phase.cos().max(0.) * 15.;
    let knee = hip * 0.6 + phase.sin() * 18.;
    let stroke = format!("M{hip} -67 Q{knee} -35 {foot} {}", -lift - 8.);
    let shoe = format!(
        "M{} {} q11 0 17 4 v6 h-29 q-4 -4 -1 -8 z",
        foot - 8.,
        -lift - 9.
    );
    svgr!(<g>
        <path d={stroke} fill="none" stroke={shade} stroke-width="20" stroke-linecap="round" />
        <path d={shoe} fill="#181917" stroke="#5b5b51" stroke-width="1" />
    </g>)
}

fn water_lines(t: f32, line: f32, count: usize, spacing: f32) -> Svgr<'static> {
    let marks = (0..count).map(|i| {
        let x = ((i * 196 % 1733) as f32 + t * (34. + (i % 4) as f32 * 3.)) % 1970. - 70.;
        let y = line + i as f32 * spacing + (t * 3.7 + i as f32).sin() * 8.;
        let w = 186. + (i * 17 % 260) as f32;
        let pattern = format!("M{x} {y} q{} -13 {w} 0 m-{} 7 h-{}", w / 2., w * 0.25, w * 0.51);
        let alpha = 0.14 + 0.14 * (t * 1.8 + i as f32).sin().abs();
        svgr!(<path d={pattern} stroke="#aaa99d" opacity={alpha} stroke-width="3" fill="none" />)
    }).collect::<Vec<_>>();
    svgr!(<g>{marks}</g>)
}

fn window_ripples(t: f32, x: f32, y: f32, width: f32) -> Svgr<'static> {
    let streaks = (0..8)
        .map(|i| {
            let drift = 17. * (t * 3.3 + i as f32 * 1.4).sin();
            let half = width * (0.15 + 0.07 * i as f32);
            let cy = y + i as f32 * 8.;
            let alpha = 0.21 - i as f32 * 0.018;
            svgr!(<path d={format!("M{} {cy}h{}", x + drift - half, half * 2.)}
                fill="none" stroke="#e0dbbf" stroke-width="2.2" opacity={alpha} />)
        })
        .collect::<Vec<_>>();
    svgr!(<g>{streaks}</g>)
}

fn rain(t: f32, drops: u32, opacity: f32, width: f32) -> Svgr<'static> {
    use std::fmt::Write;

    let mut path = String::with_capacity(drops as usize * 32);
    for id in 0..drops {
        let pitch = ((id * 359 + 91) % 997) as f32;
        let x = ((id * 173 + 31) as f32 - t * (97. + pitch * 0.08)).rem_euclid(2040.) - 25.;
        let y = ((id * 389 + 59) as f32 + t * (1210. + pitch * 0.44)).rem_euclid(1180.) - 91.;
        let length = 31. + pitch * 0.086;
        let lean = -length * 0.29;
        let _ = write!(path, "M{x:.1} {y:.1}l{lean:.1} {length:.1}");
    }
    svgr!(<path d={path} fill="none" stroke="#d0d0c8" stroke-width={width} opacity={opacity} />)
}

fn caption_shade() -> Svgr<'static> {
    svgr!(<g>
        <defs>
            <linearGradient id="illustration-caption-shade" x1="0%" x2="0%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#090909" stop-opacity="0" />
                <stop offset="1" stop-color="#090909" stop-opacity="0.98" />
            </linearGradient>
        </defs>
        <rect x="0" y="866" width="1920" height="214" fill="url(#illustration-caption-shade)" />
    </g>)
}

pub fn review_room(t: f32) -> Svgr<'static> {
    let reach = ease(t, 0.80, 3.56);
    let lean = ease(t, 1.16, 3.64);
    let camera = format!(
        "translate({} {}) scale({})",
        -73. * lean,
        -47. * lean,
        1. + 0.067 * lean
    );
    let px = 632. + 223. * reach;
    let py = 748. + 51. * reach;
    let prot = -12. + 13. * reach;
    let paper = format!("translate({px} {py}) rotate({prot} 0 0)");

    // Left arm & hand stay attached to the left margin of the sliding document
    let prad = prot.to_radians();
    let lhand_x = px + 14. * prad.cos() - 40. * prad.sin();
    let lhand_y = py + 14. * prad.sin() + 40. * prad.cos();
    let (lsleeve_fill, lsleeve_edge) = bent_sleeve(
        (472., 640.),
        (598., 742.),
        (lhand_x - 20., lhand_y - 12.),
        36.,
        25.,
        14.,
    );

    // Right arm pivots its fixed-length forearm smoothly toward the packet
    let reach_r = ease(t, 1.32, 4.37);
    let relbow = (1358. - 24. * reach_r, 756. + 4. * reach_r);
    let r_ang = 2.90 + 0.08 * reach_r;
    let rwrist = (relbow.0 + 178. * r_ang.cos(), relbow.1 + 178. * r_ang.sin());
    let rhand_x = rwrist.0 - 18.;
    let rhand_y = rwrist.1 + 5.;
    let (rsleeve_fill, rsleeve_edge) = bent_sleeve((1492., 638.), relbow, rwrist, 36., 24., 13.);

    let title = arrive(t, 0.15, 0.67);
    svgr!(<g>
        <defs>
            <radialGradient id="room-light" cx="53%" cy="43%" r="64%">
                <stop offset="0" stop-color="#676861" />
                <stop offset="1" stop-color="#212220" />
            </radialGradient>
            <linearGradient id="room-table" x1="0%" x2="0%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#75756d" />
                <stop offset="1" stop-color="#30312d" />
            </linearGradient>
        </defs>
        <rect width="1920" height="1080" fill="url(#room-light)" />
        <g transform={camera}>
        <path d="M-20 883V188H1940V873 M-20 520H1940"
            stroke="#6b6c63" stroke-width="4" fill="none" opacity="0.43" />
        <g>
            <rect x="607" y="160" width="630" height="432" fill="#a4a496" />
            <path d="M609 554L775 352L952 447L1077 280L1245 454V598H609Z" fill="#62635b" />
            <path d="M622 556V456H690V523H741V403H800V522H873V382H943V540H992V371H1062V482H1131V401H1226V592H622Z"
                fill="#4a4b45" />
            <path d="M822 160V592M1024 160V592M607 375H1237"
                fill="none" stroke="#292a27" stroke-width="13" />
            <rect x="607" y="160" width="630" height="432" fill="none" stroke="#292a27" stroke-width="16" />
        </g>
        // Left council member
        <path d="M349 596Q521 526 684 639L729 836L294 846Z" fill="#2e2f2b" />
        <path d="M493 539Q492 492 526 460Q574 412 613 446Q649 472 640 519L657 543L637 548L630 575Q604 602 574 598L571 633L525 606L516 568Z"
            fill="#a4a292" stroke="#353632" stroke-width="7" />
        <path d="M486 538Q474 464 537 439Q597 401 636 457Q597 468 569 485L559 523L541 537L536 570L514 570Z"
            fill="#282925" />
        <path d="M620 522Q631 517 640 523M625 556L638 555M553 553Q546 541 556 536Q569 534 570 551"
            stroke="#5e5d4f" stroke-width="3.2" fill="none" stroke-linecap="round" />
        <path d="M517 476Q571 423 619 452M532 481Q558 461 594 450"
            stroke="#6c6959" stroke-width="3" fill="none" opacity="0.65" />
        // Right council member
        <path d="M1326 603Q1493 494 1679 596L1777 819H1248Z" fill="#43443e" />
        <path d="M1454 533L1436 510L1460 476Q1462 432 1503 419Q1539 408 1577 447L1579 530Q1565 569 1529 575V611L1480 599V562Z"
            fill="#a7a494" stroke="#373832" stroke-width="7" />
        <path d="M1457 478Q1435 422 1497 405Q1553 395 1584 447L1587 540L1555 577L1541 537L1542 483Q1501 467 1457 478Z"
            fill="#292a25" />
        <path d="M1449 505L1470 502M1457 535L1471 535M1540 504Q1553 492 1554 511Q1552 525 1538 524"
            stroke="#656053" stroke-width="3.2" fill="none" stroke-linecap="round" />
        <path d="M1487 425Q1536 394 1570 449M1548 445Q1567 477 1568 514"
            stroke="#817d67" stroke-width="3" fill="none" opacity="0.58" />
        <path d="M1480 594L1502 642L1528 594Z" fill="#c8c4b4" />
        <path d="M1474 596L1502 644L1534 596" fill="none" stroke="#2d2e29" stroke-width="3" stroke-linejoin="round" />
        // Table and folders (kept strictly inside tabletop above y=908)
        <path d="M0 909L341 723L1548 725L1920 910V1080H0Z" fill="url(#room-table)" />
        <path d="M1920 908H0L345 724H1547Z" fill="none" stroke="#a2a095" stroke-width="4" />
        <path d="M288 806L598 796L712 874L388 886Z" fill="#252621" stroke="#9e9d90" stroke-width="3" />
        <path d="M1210 806L1445 752L1665 836L1428 886Z" fill="#302f28" stroke="#a7a397" stroke-width="3" />
        <g transform={paper}>
            <path d="M-26 2H219L263 113H16Z" fill="#949185" />
            <path d="M0 0H224L250 102H25Z" fill="#d4d0c1" />
            <path d="M31 23H186 M42 45H213 M46 58H213 M54 73H182 M60 87H135" stroke="#626159" stroke-width="3" />
        </g>
        // Left bent arm + hand resting on packet margin (seam-free shoulder)
        <path d={lsleeve_fill} fill="#31332d" />
        <path d={lsleeve_edge} fill="none" stroke="#1f201c" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        <path d={format!("M{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}Z",
            lhand_x - 24., lhand_y - 17.,
            lhand_x + 4., lhand_y - 19.,
            lhand_x + 15., lhand_y - 3.,
            lhand_x + 7., lhand_y + 13.,
            lhand_x - 22., lhand_y + 4.)}
            fill="#a4a292" stroke="#353632" stroke-width="2.5" stroke-linejoin="round" />
        <path d={format!("M{:.1} {:.1}L{:.1} {:.1}M{:.1} {:.1}L{:.1} {:.1}",
            lhand_x - 4., lhand_y - 7., lhand_x + 8., lhand_y - 5.,
            lhand_x - 5., lhand_y + 1., lhand_x + 7., lhand_y + 3.)}
            stroke="#656254" stroke-width="1.8" stroke-linecap="round" />
        // Right bent arm + resting hand on table (seam-free shoulder)
        <path d={rsleeve_fill} fill="#464740" />
        <path d={rsleeve_edge} fill="none" stroke="#292a25" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        <path d={format!("M{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}Z",
            rwrist.0 + 4., rwrist.1 - 11.,
            rhand_x - 16., rhand_y - 12.,
            rhand_x - 22., rhand_y + 3.,
            rhand_x - 6., rhand_y + 14.,
            rwrist.0 + 4., rwrist.1 + 11.)}
            fill="#a7a494" stroke="#373832" stroke-width="2.5" stroke-linejoin="round" />
        <path d={format!("M{:.1} {:.1}L{:.1} {:.1}M{:.1} {:.1}L{:.1} {:.1}",
            rhand_x - 4., rhand_y - 2., rhand_x - 16., rhand_y,
            rhand_x - 4., rhand_y + 4., rhand_x - 15., rhand_y + 5.)}
            stroke="#676456" stroke-width="1.8" stroke-linecap="round" />
        </g>
        {scenario_mark()}
        <text x="98" y="193" fill="#e2dfd2" opacity={title} font-family={FONT} font-size="45" font-weight="700"
            letter-spacing="2">"AT THE HEARING"</text>
        {caption_shade()}
    </g>)
}

fn bent_sleeve(
    s: (f32, f32),
    e: (f32, f32),
    w: (f32, f32),
    ws: f32,
    we: f32,
    ww: f32,
) -> (String, String) {
    let a1 = (e.1 - s.1).atan2(e.0 - s.0);
    let a2 = (w.1 - e.1).atan2(w.0 - e.0);
    let (n1x, n1y) = (-a1.sin(), a1.cos());
    let (n2x, n2y) = (-a2.sin(), a2.cos());
    let (nx, ny) = (n1x + n2x, n1y + n2y);
    let nlen = (nx * nx + ny * ny).sqrt().max(0.001);
    let (nex, ney) = (nx / nlen, ny / nlen);
    let s_top = (s.0 - n1x * ws, s.1 - n1y * ws);
    let s_bot = (s.0 + n1x * ws, s.1 + n1y * ws);
    let e_top = (e.0 - nex * we, e.1 - ney * we);
    let e_bot = (e.0 + nex * we * 1.15, e.1 + ney * we * 1.15);
    let w_top = (w.0 - n2x * ww, w.1 - n2y * ww);
    let w_bot = (w.0 + n2x * ww, w.1 + n2y * ww);
    let m_se_top = ((s_top.0 + e_top.0) / 2., (s_top.1 + e_top.1) / 2.);
    let m_ew_top = ((e_top.0 + w_top.0) / 2., (e_top.1 + w_top.1) / 2.);
    let m_se_bot = ((s_bot.0 + e_bot.0) / 2., (s_bot.1 + e_bot.1) / 2.);
    let m_ew_bot = ((e_bot.0 + w_bot.0) / 2., (e_bot.1 + w_bot.1) / 2.);
    let fill = format!(
        "M{:.1} {:.1}L{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}L{:.1} {:.1}L{:.1} {:.1}L{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}L{:.1} {:.1}Z",
        s_top.0,
        s_top.1,
        m_se_top.0,
        m_se_top.1,
        e_top.0,
        e_top.1,
        m_ew_top.0,
        m_ew_top.1,
        w_top.0,
        w_top.1,
        w_bot.0,
        w_bot.1,
        m_ew_bot.0,
        m_ew_bot.1,
        e_bot.0,
        e_bot.1,
        m_se_bot.0,
        m_se_bot.1,
        s_bot.0,
        s_bot.1,
    );
    let edge = format!(
        "M{:.1} {:.1}L{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}L{:.1} {:.1} M{:.1} {:.1}L{:.1} {:.1}Q{:.1} {:.1} {:.1} {:.1}L{:.1} {:.1}",
        s_top.0,
        s_top.1,
        m_se_top.0,
        m_se_top.1,
        e_top.0,
        e_top.1,
        m_ew_top.0,
        m_ew_top.1,
        w_top.0,
        w_top.1,
        s_bot.0,
        s_bot.1,
        m_se_bot.0,
        m_se_bot.1,
        e_bot.0,
        e_bot.1,
        m_ew_bot.0,
        m_ew_bot.1,
        w_bot.0,
        w_bot.1,
    );
    (fill, edge)
}

fn pack_bag(t: f32) -> Svgr<'static> {
    let lift = ease(t, 0.33, 1.34);
    let pack = ease(t, 1.36, 2.74);
    let reach = ease(t, 2.78, 3.45);
    let take = ease(t, 3.55, 5.87);
    let push = ease(t, 0., 5.98);
    let camera = format!(
        "translate({} {}) scale({})",
        -66. * push,
        -42. * push,
        1. + 0.065 * push
    );
    let bag_dx = -102. * take;
    let bag_dy = -102. * take;
    let carrier = format!("translate({} {bag_dy})", -134. + bag_dx);
    let lamp = 0.22 + 0.18 * ease(t, 0.4, 0.54) * (1. - ease(t, 0.54, 0.95));
    // Lower the bottle into the bag mouth (y=728), release it inside behind the front lip,
    // then lift cleanly to the apex of the handle (y=612) and track the lifted bag.
    let hand_x = 655. + 189. * lift + 66. * pack + 11. * reach + bag_dx;
    let hand_y = 690. - 135. * lift + 173. * pack - 116. * reach + bag_dy;
    let hand_angle = -5. - 10. * lift + 32. * pack - 21. * reach - 10. * take;
    let open_fingers = ease(t, 2.60, 2.88) * (1. - ease(t, 3.18, 3.45));
    let lean = 52. * ease(t, 0.34, 2.41) - 28. * take;
    let torso = format!("translate({lean} 0)");
    let (bottle_x, bottle_y) = if t < 2.78 {
        (hand_x + 15., hand_y + 6.)
    } else {
        (925. + bag_dx, 765. + bag_dy)
    };
    let bottle = format!(
        "translate({bottle_x} {bottle_y}) rotate({})",
        -10. + 12. * lift - 2. * pack
    );
    svgr!(<g>
        <defs>
            <radialGradient id="home-lamp" cx="56%" cy="51%" r="71%">
                <stop offset="0" stop-color="#767568" />
                <stop offset="1" stop-color="#1a1b19" />
            </radialGradient>
            <linearGradient id="wood-table" x1="10%" x2="80%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#68665b" />
                <stop offset="1" stop-color="#34352e" />
            </linearGradient>
            <linearGradient id="packing-hand" x1="12%" y1="7%" x2="76%" y2="100%">
                <stop offset="0" stop-color="#c6bfaa" />
                <stop offset="1" stop-color="#928c78" />
            </linearGradient>
            <linearGradient id="packing-sleeve" x1="0%" y1="0%" x2="100%" y2="80%">
                <stop offset="0" stop-color="#43463e" />
                <stop offset="0.45" stop-color="#4d5147" />
                <stop offset="1" stop-color="#565b50" />
            </linearGradient>
        </defs>
        <rect width="1920" height="1080" fill="#1d1e1c" />
        <g transform={camera}>
            <rect width="2050" height="1080" fill="url(#home-lamp)" />
            <path d="M0 414H1920M0 430H1920M0 605H1920" stroke="#878578" opacity="0.22" stroke-width="3" />
            <svg x="1067" y="96" width="655" height="454" viewBox="0 0 655 454" overflow="hidden">
                <rect width="655" height="454" fill="#6d706c" />
                <g transform="translate(-20 -205) scale(.58)">
                    {skyline(0., 1080., 1., "#343632", true)}
                    {rain(t + 0.64, 150, 0.49, 2.8)}
                </g>
            </svg>
            <rect x="1067" y="96" width="655" height="454" fill="#c6c6bf" opacity={lamp} />
            <path d="M1067 96H1722V550H1067Z M1375 96V550 M1067 340H1722" fill="none" stroke="#292b27" stroke-width="15" />
            <g transform={torso}>
            <path d="M-95 872L15 552Q135 458 280 486Q461 496 534 674L612 942Z" fill="#42443d" />
            <path d="M134 472Q115 402 155 350Q206 282 290 317Q365 350 358 427L379 466L349 479L335 531Q278 544 252 519L235 558L190 521L184 480Z" fill="#a7a494" stroke="#3d3e37" stroke-width="9" />
            <path d="M138 470Q107 425 143 357Q181 289 268 309Q323 320 348 359Q270 357 235 405L215 449L183 481Z" fill="#292b25" />
            <path d="M148 393Q191 324 275 337M159 413Q214 350 291 348" fill="none" stroke="#6c6a58" stroke-width="4" opacity="0.62" />
            <path d="M314 427Q335 423 348 433M335 486L349 485" fill="none" stroke="#585546" stroke-width="4" />
            <path d="M239 541Q276 597 316 685M198 581Q209 644 182 732" fill="none" stroke="#888777" stroke-width="4" opacity="0.41" />
            </g>
            <path d="M1076 341L1333 101M1174 480L1521 103M1348 508L1717 138"
                stroke="#d7d8cd" stroke-width="11" opacity="0.085" />
            <path d="M0 938L412 616H1532L1920 897V1080H0Z" fill="url(#wood-table)" />
            <path d="M-6 940H1932M361 688H1620M281 754H1710M142 851H1839" stroke="#aaa598" stroke-width="3" opacity="0.23" />
            <path d="M230 881L491 801L618 836L364 922Z" fill="#312f29" stroke="#969388" stroke-width="4" />
            <path d="M1185 710L1332 644L1555 685L1407 761Z" fill="#c3bfb1" />
            <path d="M1222 708L1394 733M1258 692L1436 718M1301 672L1473 700" stroke="#66635a" stroke-width="3" />
            <ellipse cx={935. + bag_dx} cy="913" rx={143. + take * 24.} ry="16"
                fill="#1b1d19" opacity={0.31 - 0.16 * take} />
            <g transform={carrier.clone()}>
                <path d="M920 897L913 718Q935 649 999 642L1102 647Q1172 650 1196 719L1227 871Q1218 911 1171 923H969Q928 920 920 897Z" fill="#484b43" stroke="#23241f" stroke-width="8" />
                <path d="M952 730Q1004 684 1090 696Q1149 703 1186 744Q1059 768 952 730Z" fill="#1b1c18" />
                <path d="M992 679L995 636Q1020 603 1067 612Q1108 625 1117 663" stroke="#3b3d35" stroke-width="20" fill="none" />
                <path d="M1000 645Q1022 612 1067 618Q1101 627 1108 655" stroke="#777569" stroke-width="2.5" fill="none" />
            </g>
            <g transform={bottle}>
                <rect x="-12" y="-63" width="24" height="18" rx="4" fill="#dad7c9" />
                <path d="M-13-47H13L27-31V51Q26 58 18 60H-18Q-27 58-27 50V-30Z"
                    fill="#a9aaa1" stroke="#42453c" stroke-width="3.5" />
                <path d="M-25 0H25V30H-25Z" fill="#666c60" />
                <path d="M-16-28V47" stroke="#dcdbd0" stroke-width="2.5" opacity="0.48" />
            </g>
            {packing_arm(lean, hand_x, hand_y, hand_angle, open_fingers)}
            <g transform={carrier}>
                <path d="M921 739Q1025 769 1197 748L1207 797H923Z" fill="#55574c" />
                <path d="M926 762Q1047 808 1198 762L1216 869Q1201 911 1161 916H962Q933 912 924 880Z" fill="#66695c" stroke="#34362f" stroke-width="6" />
                <path d="M952 816Q1056 841 1188 811" stroke="#bdb9a9" stroke-width="4" fill="none" />
                <path d="M948 789L952 865Q967 898 1005 900L1162 889Q1191 886 1197 854"
                    fill="none" stroke="#b4aea0" stroke-width="2" stroke-dasharray="6 6" opacity="0.68" />
                <path d="M972 851L1011 853L1009 872H971Z" fill="#d1cbb4" opacity="0.6" />
            </g>
        </g>
        {caption_shade()}
    </g>)
}

fn packing_arm(lean: f32, x: f32, y: f32, angle: f32, open: f32) -> Svgr<'static> {
    let shoulder_x = 258. + lean;
    let shoulder_y = 584.;
    let radians = angle.to_radians();
    let wrist_x = x - 27. * radians.cos();
    let wrist_y = y - 27. * radians.sin();
    let elbow_x = shoulder_x + 0.44 * (wrist_x - shoulder_x);
    let elbow_y = 648. + (wrist_y - 640.) * 0.36;

    let a1 = (elbow_y - shoulder_y).atan2(elbow_x - shoulder_x);
    let a2 = (wrist_y - elbow_y).atan2(wrist_x - elbow_x);
    let (n1x, n1y) = (-a1.sin(), a1.cos());
    let (n2x, n2y) = (-a2.sin(), a2.cos());
    let nx_sum = n1x + n2x;
    let ny_sum = n1y + n2y;
    let n_len = (nx_sum * nx_sum + ny_sum * ny_sum).sqrt().max(0.001);
    let (nex, ney) = (nx_sum / n_len, ny_sum / n_len);

    let s_top = (shoulder_x - n1x * 36., shoulder_y - n1y * 36.);
    let s_bot = (shoulder_x + n1x * 36., shoulder_y + n1y * 36.);
    let e_top = (elbow_x - nex * 26., elbow_y - ney * 26.);
    let e_bot = (elbow_x + nex * 33., elbow_y + ney * 33.);
    let w_top = (wrist_x - n2x * 16., wrist_y - n2y * 16.);
    let w_bot = (wrist_x + n2x * 16., wrist_y + n2y * 16.);
    let s_back = (shoulder_x - a1.cos() * 24., shoulder_y - a1.sin() * 24.);

    let sleeve_fill = format!(
        "M{:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1} L{:.1} {:.1} L{:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1}Z",
        s_top.0,
        s_top.1,
        (s_top.0 + e_top.0) / 2.,
        (s_top.1 + e_top.1) / 2. - 2.,
        e_top.0,
        e_top.1,
        w_top.0,
        w_top.1,
        w_bot.0,
        w_bot.1,
        (e_bot.0 + w_bot.0) / 2.,
        (e_bot.1 + w_bot.1) / 2. + 3.,
        e_bot.0,
        e_bot.1,
        (s_bot.0 + e_bot.0) / 2. - 4.,
        (s_bot.1 + e_bot.1) / 2. + 5.,
        s_bot.0,
        s_bot.1,
        s_back.0,
        s_back.1,
        s_top.0,
        s_top.1,
    );
    let sleeve_edges = format!(
        "M{:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1} L{:.1} {:.1} M{:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1}",
        s_top.0,
        s_top.1,
        (s_top.0 + e_top.0) / 2.,
        (s_top.1 + e_top.1) / 2. - 2.,
        e_top.0,
        e_top.1,
        w_top.0,
        w_top.1,
        s_bot.0,
        s_bot.1,
        (s_bot.0 + e_bot.0) / 2. - 4.,
        (s_bot.1 + e_bot.1) / 2. + 5.,
        e_bot.0,
        e_bot.1,
        (e_bot.0 + w_bot.0) / 2.,
        (e_bot.1 + w_bot.1) / 2. + 3.,
        w_bot.0,
        w_bot.1,
    );
    let crease = format!(
        "M{:.1} {:.1} Q{:.1} {:.1} {:.1} {:.1}",
        e_top.0 - 12.,
        e_top.1 + 14.,
        e_top.0 + 4.,
        e_top.1 + 6.,
        e_top.0 + 20.,
        e_top.1 + 11.,
    );
    let hand = format!("translate({x} {y}) rotate({angle})");
    let thumb = format!(
        "M-10 -12Q1 {} 17 -21Q27 -19 23 -12Q21 -8 11 -6",
        -27. - 9. * open
    );
    let fingers = format!(
        "M-29-14Q-13-20 1-14C19 {} 32 {} 30 {}Q29 18 21 17L17 13Q20 22 11 23L5 18Q3 24 -4 21L-13 15Q-23 14 -30 9Z",
        -12. - 9. * open,
        -7. - 15. * open,
        4. - 10. * open,
    );
    svgr!(<g>
        <path d={sleeve_fill} fill="url(#packing-sleeve)" />
        <path d={sleeve_edges} fill="none" stroke="#2b2d27" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
        <path d={crease} fill="none" stroke="#2f322b" stroke-width="3" stroke-linecap="round" opacity="0.65" />
        <g transform={hand}>
            <path d="M-39-18L-26-18L-24 17L-40 16Z" fill="#41463e" stroke="#2e302a" stroke-width="2" />
            <path d={fingers} fill="url(#packing-hand)" stroke="#4d4c41" stroke-width="2.4" />
            <path d="M24 7Q21 11 17 13M12 11Q9 16 5 18M1 10Q-4 16-9 16"
                stroke="#6a6658" stroke-width="1.9" fill="none" stroke-linecap="round" />
            <path d={thumb} fill="url(#packing-hand)" stroke="#554f43" stroke-width="2" stroke-linecap="round" />
        </g>
    </g>)
}

pub fn review_desk(t: f32) -> Svgr<'static> {
    let shift = 29. * ease(t, 0., 10.8);
    let camera = format!(
        "translate({} {}) scale({})",
        -shift,
        -shift * 0.31,
        1. + shift / 1930.
    );
    svgr!(<g>
        <defs>
            <radialGradient id="desk-lamp" cx="57%" cy="30%" r="71%">
                <stop offset="0" stop-color="#54544b" />
                <stop offset="1" stop-color="#101110" />
            </radialGradient>
        </defs>
        <rect width="1920" height="1080" fill="url(#desk-lamp)" />
        <g transform={camera}>
            <path d="M-4 852L1934 756M-4 876L1934 780M-4 921L1934 825" stroke="#7a786d" opacity="0.21" stroke-width="3" />
            {desk_sheet(435., 552., -10., "Reported figures", "Annual fiscal filing", ease(t, 0.23, 1.13))}
            {desk_sheet(961., 582., -2., "Activities", "Annual work plan", ease(t, 3.12, 4.08))}
            {desk_sheet(1486., 552., 8., "Carryovers", "Trust fund ledger", ease(t, 5.63, 6.64))}
        </g>
        {scenario_mark()}
        <text x="96" y="234" font-size="81" font-family={FONT} font-weight="700" fill={PAPER} letter-spacing="-2.4"
            opacity={arrive(t, 0.28, 0.96)}>"What should the council ask for?"</text>
        {caption_shade()}
    </g>)
}

fn desk_sheet(
    x: f32,
    y: f32,
    angle: f32,
    title: &'static str,
    detail: &'static str,
    progress: f32,
) -> Svgr<'static> {
    let transform = format!(
        "translate({x} {}) rotate({angle})",
        y + 197. * (1. - progress)
    );
    svgr!(<g transform={transform} opacity={progress}>
        <rect x="-208" y="-192" width="430" height="424" rx="10" fill="#111210" opacity="0.8" />
        <rect x="-218" y="-209" width="428" height="416" rx="8" fill="#d9d7cd" />
        <path d="M-176 -109H154M-176 65H148M-176 119H147M-176 159H51" stroke="#98978d" stroke-width="3" />
        <path d="M-174 -164H-69" stroke="#303129" stroke-width="8" />
        <text x="-174" y="-37" font-size="38" font-family={FONT} font-weight="700" fill="#23241e">{title}</text>
        <text x="-174" y="16" font-size="26" font-family={FONT} font-weight="600" fill="#46473d">{detail}</text>
    </g>)
}

pub fn shelter_morning(t: f32) -> Svgr<'static> {
    let dawn = ease(t, 0.6, 5.8);
    let push = ease(t, 0., 7.95);
    let camera = format!(
        "translate({} {}) scale({})",
        -78. * push,
        -17. * push,
        1. + 0.047 * push
    );
    let breath = (t * 1.5).sin() * 2.5;
    let child = format!("translate(0 {breath})");
    let window_glow = 0.22 + 0.61 * dawn;
    let proposal = arrive(t, 0.55, 1.34);
    let owners = arrive(t, 4.25, 4.93);
    svgr!(<g>
        <defs>
            <radialGradient id="shelter-hall" cx="71%" cy="46%" r="75%">
                <stop offset="0" stop-color="#69695f" />
                <stop offset="0.69" stop-color="#3e4039" />
                <stop offset="1" stop-color="#20221e" />
            </radialGradient>
            <linearGradient id="morning-glass" x1="10%" x2="60%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#b2b0a4" />
                <stop offset="1" stop-color="#f1e8cb" />
            </linearGradient>
        </defs>
        <rect width="1920" height="1080" fill="url(#shelter-hall)" />
        <g transform={camera}>
            <path d="M0 335H1920M0 353H1920M0 690H1920" stroke="#7a7a69" stroke-width="4" fill="none" opacity="0.62" />
            <path d="M1020 552L1739 552L1940 1080H440Z" fill="#d3ca9d" opacity={0.08 + 0.14 * dawn} />
            <rect x="1020" y="122" width="719" height="430" fill="url(#morning-glass)" opacity={window_glow} />
            <svg x="1020" y="122" width="719" height="430" viewBox="0 0 719 430" overflow="hidden">
                <path d="M-20 390L149 269L315 321L454 230L588 286L740 188V470H-20Z" fill="#727266" />
                {skyline(-15., 485., 0.78, "#56584c", true)}
                <g transform="translate(-120 -140) scale(.69)">{rain(t, 44, 0.19 * (1. - dawn), 2.0)}</g>
            </svg>
            <path d="M1034 223Q1196 208 1272 214T1714 204" stroke="#e5dfc8" stroke-width="3" fill="none" opacity={0.25 * dawn} />
            <path d="M1020 122H1739V552H1020Z M1251 122V552 M1484 122V552 M1020 350H1739" stroke="#2c2d25" stroke-width="17" fill="none" />
            // Seated parent (torso extends behind tabletop y=822)
            <path d="M298 880L295 742Q309 656 392 644Q486 628 538 730L584 880Z" fill="#7c7c6b" stroke="#3d4035" stroke-width="7" />
            <path d="M385 632Q366 582 397 529Q436 480 495 518Q533 544 523 590L538 613L517 620L511 649Q478 672 439 661L430 695L398 672Z" fill="#b5b29e" />
            <path d="M404 571Q425 554 437 563Q444 582 429 601L417 626L432 658L418 672L395 656Z"
                fill="#d4ccac" opacity="0.29" />
            <path d="M383 631Q359 571 396 531Q425 488 472 505Q505 514 518 539Q460 545 439 580L422 629L414 654Z" fill="#30322a" />
            <path d="M490 584Q505 577 514 581M502 626L511 627" stroke="#7c7c6b" stroke-width="3" fill="none" />
            // Seated child (torso extends cleanly behind tabletop y=822)
            <g transform={child}>
                <path d="M542 882L554 754Q570 716 619 715Q665 715 695 762L718 882Z" fill="#aaa695" stroke="#494b3d" stroke-width="6" />
                <path d="M580 712Q559 679 573 639Q594 596 642 611Q665 619 673 644L678 668L693 682L676 688L668 711Q644 733 612 725L606 742Z" fill="#c8c2ac" />
                <path d="M572 695Q548 665 576 625Q605 589 642 610Q670 621 675 645Q613 630 597 684L594 707Z" fill="#46473b" />
                <path d="M649 673L667 670M658 703L667 702" stroke="#777364" stroke-width="3" fill="none" />
                <path d="M608 733Q614 776 644 816" stroke="#535146" stroke-width="11" stroke-linecap="round" fill="none" />
                <path d="M578 648Q604 610 648 628" stroke="#8b856e" stroke-width="3" opacity="0.68" fill="none" />
            </g>
            // Parent's protective arm resting along child's back/shoulder (seam-free shoulder root)
            <path d="M398 670Q432 676 448 704L552 752L542 786L424 738Q392 718 398 670Z"
                fill="#757666" />
            <path d="M402 670Q434 676 448 704L552 752 M542 786L424 738Q406 728 402 712"
                fill="none" stroke="#3d4035" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity="0.55" />
            // Third seated resident at right end of table (proper neck, gentle profile, and lower torso behind tabletop)
            <path d="M1486 880Q1498 748 1568 734Q1638 724 1678 796L1702 880Z" fill="#484a3d" stroke="#2c2e25" stroke-width="5" />
            <path d="M1558 712L1556 750L1598 750L1594 714Z" fill="#8f8e7b" />
            <path d="M1558 730L1577 754L1598 732Z" fill="#a2a08d" stroke="#2c2e25" stroke-width="2.5" stroke-linejoin="round" />
            <path d="M1556 694Q1544 658 1570 638Q1606 620 1626 664Q1630 706 1600 726Q1574 736 1558 716Q1551 707 1549 701Q1550 698 1555 693Z"
                fill="#8f8e7b" stroke="#2d2e26" stroke-width="4.5" stroke-linejoin="round" />
            <path d="M1556 675L1570 672M1558 706L1568 706" stroke="#45443a" stroke-width="2.6" fill="none" stroke-linecap="round" />
            <path d="M1548 678Q1536 636 1578 626Q1618 622 1632 658Q1634 694 1612 716L1598 692Q1592 664 1564 662Z" fill="#36382e" />
            // Full-width shelter table in front of all three seated people
            <path d="M120 822L1760 822L1828 894H58Z" fill="#46473c" stroke="#23241c" stroke-width="7" stroke-linejoin="round" />
            <path d="M58 894H1828V918H58Z" fill="#2c2d25" stroke="#1b1c17" stroke-width="4" />
            <path d="M154 918L134 1052M1738 918L1758 1052" stroke="#292b23" stroke-width="23" stroke-linecap="round" />
            <path d="M140 854H1742" stroke="#6d6d5f" stroke-width="2.5" opacity="0.35" />
            // Bag resting squarely on tabletop with contact shadow
            <ellipse cx="976" cy="872" rx="108" ry="11" fill="#181915" opacity="0.40" />
            <g transform="translate(0 -54)">
                <path d="M874 910L881 757Q916 735 971 743L1051 757L1077 898Q1026 926 968 928Z"
                    fill="#57574b" stroke="#34362d" stroke-width="7" />
                <path d="M907 756Q903 721 950 721Q988 721 994 747M912 826Q987 857 1059 822"
                    fill="none" stroke="#b3ac96" stroke-width="6" opacity="0.69" />
                <path d="M918 846L921 881Q948 913 989 912L1041 899" fill="none" stroke="#cec4a9"
                    stroke-width="2.4" stroke-dasharray="8 8" opacity="0.59" />
            </g>
        </g>
        {scenario_mark()}
        <g font-family={FONT} fill={PAPER}>
            <text x="100" y="233" font-size="63" font-weight="700" letter-spacing="-1.4"
                opacity={proposal}>"Before the next budget vote"</text>
            <text x="102" y="303" font-size="38" font-weight="500" opacity={owners}>"Record the answer, owner and due date."</text>
        </g>
        {caption_shade()}
    </g>)
}
