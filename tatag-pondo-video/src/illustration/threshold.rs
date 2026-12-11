use fframes::{Svgr, svgr};

use super::{caption_shade, rain};
use crate::{FONT, PAPER, arrive, ease};

pub(super) fn flooded_doorway(t: f32) -> Svgr<'static> {
    let approach = ease(t, 0., 2.26);
    let glance = ease(t, 0.22, 0.85);
    let breath = (t * 2.15).sin();
    let camera = format!(
        "translate({} {}) scale({})",
        -49. * approach,
        -20. * approach,
        1. + 0.055 * approach
    );
    let pose = format!(
        "translate(0 {}) rotate({} 1339 559)",
        2. * breath,
        3.4 * glance
    );
    let eye = 3. * glance;
    let crest = 733. - 52. * ease(t, 0.08, 2.26) + 4. * (t * 4.7).sin();
    let water = format!(
        "M-40 {} Q340 {} 634 {} T1240 {} T1970 {} V1120H-40Z",
        crest + 145.,
        crest - 68.,
        crest + 38.,
        crest + 43.,
        crest + 32.
    );
    let wash = format!(
        "M-40 {} Q340 {} 634 {} T1240 {} T1970 {}",
        crest + 145.,
        crest - 68.,
        crest + 38.,
        crest + 43.,
        crest + 32.
    );
    let drops = (0..12)
        .map(|index| {
            let age = (t * 0.8 + index as f32 * 0.39).fract();
            let cx = 285. + ((index * 419) % 1243) as f32;
            let cy = crest + 61. + ((index * 59) % 226) as f32;
            svgr!(<ellipse cx={cx} cy={cy} rx={6. + age * 46.} ry={2. + age * 7.} fill="none"
            stroke="#d3d3ca" stroke-width="1.8" opacity={0.32 * (1. - age)} />)
        })
        .collect::<Vec<_>>();
    let lit = 0.09 + 0.11 * ease(t, 0.85, 1.02) * (1. - ease(t, 1.02, 1.32));
    let line_1 = arrive(t, 0.04, 0.42);
    let line_2 = arrive(t, 0.20, 0.62);
    let headline_exit = 1. - ease(t, 1.72, 2.18);
    svgr!(<g>
        <defs>
            <linearGradient id="door-room" x1="0%" y1="10%" x2="100%" y2="80%">
                <stop offset="0" stop-color="#0c0d0e" />
                <stop offset="0.68" stop-color="#292b2a" />
                <stop offset="1" stop-color="#44433d" />
            </linearGradient>
            <linearGradient id="door-rain-light" x1="30%" y1="0%" x2="88%" y2="100%">
                <stop offset="0" stop-color="#1e2225" />
                <stop offset="0.74" stop-color="#8e9293" />
                <stop offset="1" stop-color="#bebdb1" />
            </linearGradient>
            <linearGradient id="door-skin" x1="5%" x2="92%" y1="30%" y2="70%">
                <stop offset="0" stop-color="#e0d9c2" />
                <stop offset="0.52" stop-color="#a49c86" />
                <stop offset="1" stop-color="#5b584c" />
            </linearGradient>
            <linearGradient id="door-sweater" gradientUnits="userSpaceOnUse" x1="1235" y1="642" x2="1635" y2="847">
                <stop offset="0" stop-color="#b9b5a4" />
                <stop offset="0.64" stop-color="#5a5950" />
                <stop offset="1" stop-color="#282a28" />
            </linearGradient>
            <linearGradient id="door-current" x1="37%" x2="48%" y1="0%" y2="100%">
                <stop offset="0" stop-color="#636964" stop-opacity="0.87" />
                <stop offset="0.47" stop-color="#484d4b" />
                <stop offset="1" stop-color="#181d1e" />
            </linearGradient>
            <linearGradient id="door-heading-scrim">
                <stop offset="0" stop-color="#101112" stop-opacity="0.72" />
                <stop offset="1" stop-color="#101112" stop-opacity="0" />
            </linearGradient>
            <clipPath id="door-water-clip"><path d={water.clone()} /></clipPath>
        </defs>
        <rect width="1920" height="1080" fill="#121313" />
        <g transform={camera}>
            <rect width="1970" height="1080" fill="url(#door-room)" />
            <path d="M0 217H1900M0 428H1900M0 556H1900M0 649H1900M428 0L405 705M581 0L566 705M1730 0L1770 790"
                stroke="#858176" fill="none" stroke-width="3" opacity="0.17" />
            <svg x="654" y="0" width="492" height="748" viewBox="0 0 492 748" overflow="hidden">
                <rect width="492" height="748" fill="url(#door-rain-light)" />
                <path d="M-30 463L59 325L104 339L184 221L248 371L289 330L392 456L482 409L545 440V748H-30Z" fill="#6f7472" />
                <path d="M112 646V418L253 323L377 408V636L245 660Z" fill="#414746" />
                <path d="M66 431L251 303L417 419L385 443L245 357L113 450Z" fill="#333638" />
                <path d="M277 448L338 447V518L277 522Z" fill="#bdb8a3" />
                <path d="M310 447V521M276 484L339 482" stroke="#51534b" stroke-width="5" />
                <path d="M-15 674Q174 605 523 665V748H-15Z" fill="#868981" />
                <g transform="translate(-50 -18) scale(0.84)">{rain(t, 82, 0.68, 2.3)}</g>
                <rect width="492" height="748" fill="#d6d7d0" opacity={lit} />
            </svg>
            <path d="M610 0H656V737L604 779Z M1120 0H1172L1197 790L1143 759Z" fill="#333530" />
            <path d="M647 0V723L611 755M1126 0L1143 731L1157 769" stroke="#c7c7b9" stroke-width="5" fill="none" opacity="0.62" />
            <path d="M651 721H1140L1371 1080H318Z" fill="#b5b4a0" opacity="0.27" />
            <path d="M1135 0H1531L1475 758L1150 738Z" fill="#33332e" />
            <path d="M1171 29L1479 33L1438 663L1193 675Z M1183 280L1459 274M1191 462L1445 457"
                fill="none" stroke="#68665a" stroke-width="4" opacity="0.67" />
            <rect x="1136" y="146" width="12" height="34" rx="2" fill="#5e5d52" stroke="#22231f" stroke-width="2" />
            <rect x="1142" y="566" width="12" height="34" rx="2" fill="#5e5d52" stroke="#22231f" stroke-width="2" />

            <g transform={pose}>
                // Sweater torso and clean rounded neck/collar
                <path d="M1358 568L1354 624Q1414 664 1482 621L1478 552Z" fill="#8f8774" stroke="#2f302b" stroke-width="4" />
                <path d="M1356 588Q1414 620 1477 586L1478 552L1358 568Z" fill="#635e50" opacity="0.55" />
                <path d="M1272 653Q1312 630 1356 620Q1416 662 1482 620Q1545 636 1605 680Q1658 725 1679 800L1632 939L1242 924L1246 786Q1254 712 1272 653Z"
                    fill="url(#door-sweater)" stroke="#232521" stroke-width="7" />
                <path d="M1346 621Q1416 672 1492 622Q1498 637 1484 645Q1414 692 1338 640Z"
                    fill="#383a34" stroke="#232521" stroke-width="4" />
                <path d="M1488 625Q1534 686 1546 802L1562 918" fill="none" stroke="#292b26" stroke-width="32" />
                <path d="M1486 629Q1530 688 1538 805L1554 908" fill="none" stroke="#8f8a79" stroke-width="3" stroke-dasharray="7 8" />
                <path d="M1344 654Q1320 715 1308 860" fill="none" stroke="#393a34" stroke-width="6" opacity="0.45" />

                // Head & face in clean 3/4 view (single nose, smooth left cheekbone)
                <path d="M1332 486Q1306 416 1338 352Q1365 304 1424 297Q1509 285 1560 355Q1591 397 1561 468L1531 540Q1511 577 1465 597Q1405 623 1361 584Q1334 557 1326 518Q1322 500 1332 486Z"
                    fill="url(#door-skin)" stroke="#33352f" stroke-width="6" />
                <path d="M1398 399Q1402 446 1380 486L1372 533Q1396 566 1426 581L1464 590Q1418 611 1384 597Q1350 580 1332 536Q1323 510 1331 478Z"
                    fill="#d6cfb7" opacity="0.46" />
                <path d="M1329 480Q1296 442 1303 396Q1314 326 1378 295Q1444 259 1511 294Q1560 312 1578 369Q1596 423 1568 485L1542 524L1535 479Q1502 469 1497 427L1486 390Q1442 442 1378 431L1347 445Z"
                    fill="#202321" />
                <path d="M1317 392Q1347 323 1428 309Q1499 295 1547 341M1341 383Q1397 328 1468 329M1373 401Q1417 386 1458 359M1504 341Q1548 371 1556 416"
                    stroke="#69675a" stroke-width="3" opacity="0.59" fill="none" />
                <path d="M1348 461Q1368 449 1392 453M1415 447Q1442 437 1466 458" stroke="#47453a" stroke-width="5" fill="none" stroke-linecap="round" />
                <path d="M1347 476Q1365 466 1382 480Q1364 488 1347 476Z M1415 475Q1437 461 1458 477Q1436 487 1415 475Z" fill="#d4ceb9" />
                <ellipse cx={1362. - eye} cy={478. + eye} rx="5.8" ry="6.8" fill="#302f28" />
                <ellipse cx={1433. - eye} cy={476. + eye} rx="6.8" ry="7.8" fill="#302f28" />
                // Single 3/4 nose bridge + tip and worried mouth
                <path d="M1384 480Q1373 506 1363 522Q1372 531 1384 526" fill="none" stroke="#555045" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M1368 557Q1387 550 1407 556" fill="none" stroke="#555045" stroke-width="3.2" stroke-linecap="round" />
                <path d="M1505 489Q1500 461 1525 468Q1549 474 1536 501Q1526 519 1514 516M1512 489Q1516 477 1528 480" fill="none" stroke="#726a58" stroke-width="4" />

                // Continuous sweater sleeve emerging seamlessly from far shoulder through elbow to jamb grip
                <path d="M1288 646L1272 653Q1246 680 1222 716L1178 650L1150 676L1202 760Q1226 782 1252 752L1298 688Z"
                    fill="url(#door-sweater)" />
                <path d="M1292 696L1252 752Q1226 782 1202 760L1150 676M1178 650L1222 716Q1246 680 1272 653"
                    fill="none" stroke="#232521" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />
                <path d="M1210 718Q1221 706 1236 708" fill="none" stroke="#424138" stroke-width="3" stroke-linecap="round" />
                <path d="M1146 677L1178 646L1187 659L1155 689Z" fill="#464840" stroke="#282a25" stroke-width="2.5" />
                // Proportional hand + thumb + curled fingers wrapping around door jamb edge (~x=1138)
                <path d="M1152 674L1126 663Q1113 655 1117 640Q1121 626 1136 629L1160 642L1174 654Z"
                    fill="url(#door-skin)" stroke="#33352f" stroke-width="3" stroke-linejoin="round" />
                <path d="M1154 641Q1151 618 1140 616Q1131 617 1135 635"
                    fill="url(#door-skin)" stroke="#33352f" stroke-width="2.6" stroke-linecap="round" />
                <path d="M1119 639L1136 645M1118 648L1135 654M1122 657L1138 662"
                    stroke="#5a5547" stroke-width="2.2" stroke-linecap="round" />
            </g>

            <path d={water} fill="url(#door-current)" />
            <g clip-path="url(#door-water-clip)">
                <path d="M646 720H1144L1477 1080H270Z" fill="#ceccb6" opacity="0.15" />
                {drops}
                {super::water_lines(t * 1.28, crest + 58., 11, 24.)}
            </g>
            <path d={wash} opacity="0.57" fill="none" stroke="#c3c7bf" stroke-width="3" />
        </g>
        <rect width="1160" height="780" fill="url(#door-heading-scrim)" />
        <g font-family={FONT} font-size="105" letter-spacing="-5.3" fill={PAPER} font-weight="700" opacity={headline_exit}>
            <text x="96" y={272. + 19. * (1. - line_1)} opacity={line_1}>"Water at"</text>
            <text x="94" y={386. + 25. * (1. - line_2)} opacity={line_2}>"the door."</text>
        </g>
        {caption_shade()}
    </g>)
}
