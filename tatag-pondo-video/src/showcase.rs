use fframes::{
    AudioMap,
    AudioTimestamp::*,
    AudioTrack, Clip, Duration, FFramesContext, FFramesSyncedVideoFrame, Frame, Scene, Scenes,
    Svgr, Transform, Video,
    captions::{CaptionMode, CaptionRect, Captions},
    media::ImageData,
    svgr,
};

use crate::{Chapter, HEIGHT, WIDTH, arrive, ease, illustration, render_caption};

const FONT: &str = "Inter Variable";
const CHALK: &str = "#f0eae1";
const NIGHT: &str = "#0b0b0c";
const DEEP: &str = "#242120";
const STUDY: &str = "#191817";
const WHITE: &str = "#f5f3ed";
const AMBER: &str = "#ebc497";
const BRASS: &str = "#d6ad82";
const FAINT: &str = "#bdb8b3";
const GREY: &str = "#c8bdb1";
const VOICE_IN: f32 = 0.65;
const OPENING_LENGTH: f32 = 25.;
const SHELTER_AT: f32 = 188.;
const RUN_TIME: f32 = 210.;
const ORIGINAL_SHELTER_AT: f32 = 174.;
const SCORE_RETURN_AT: f32 = 170.;

pub struct Showcase {
    opening: Chapter,
    evidence: [Beat; 10],
    shelter: Chapter,
    credits: Chapter,
    captions: Captions,
}

impl Showcase {
    pub fn new() -> Self {
        Self {
            // Durations measured from narration, with room for visual cuts and the final hold.
            opening: Chapter::Opening,
            evidence: [
                Beat::new("local", 19.0, local),
                Beat::new("capacity", 17.0, capacity),
                Beat::new("scope", 17.0, scope),
                Beat::new("subway", 15.5, subway),
                Beat::new("authority", 17.5, authority),
                Beat::new("release", 17.0, release),
                Beat::new("expansion", 18.0, expansion),
                Beat::new("ask", 14.0, ask),
                Beat::new("packet", 14.5, packet),
                Beat::new("pilot", 13.5, pilot),
            ],
            shelter: Chapter::Closing,
            credits: Chapter::Credits,
            captions: Captions::from_media(
                "showcase.vtt",
                CaptionRect::new(156., 946., 1608., 57.),
            )
            .font(FONT, 36)
            .font_weight(600)
            .mode(CaptionMode::Highlight)
            .spoken_fill(WHITE),
        }
    }
}

impl Video for Showcase {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;

    fn duration(&self) -> Duration<'_> {
        Duration::Auto
    }

    fn define_scenes(&self) -> Scenes<'_> {
        let mut scenes: Vec<&dyn Scene> = vec![&self.opening];
        scenes.extend(self.evidence.iter().map(|beat| beat as &dyn Scene));
        scenes.extend([&self.shelter as &dyn Scene, &self.credits]);
        Scenes::from(scenes)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::from([
            AudioTrack::new("score-pitch.wav", Second(0.)..Second(SCORE_RETURN_AT + 1.5))
                .gain_db(-15.)
                .fade_out(1.5)
                .duck_under_voice(),
            // Rejoin the original score's last 40 seconds for the familiar shelter and title card.
            AudioTrack::new("score-pitch.wav", Second(SCORE_RETURN_AT)..Second(RUN_TIME))
                .offset(156.)
                .gain_db(-15.)
                .fade_in(1.5)
                .fade_out(2.)
                .duck_under_voice(),
            hit("sfx-page.wav", 60.96, 0.60, -17.),
            hit("sfx-impact.wav", 78.12, 0.63, -19.),
            hit("sfx-impact.wav", 88.74, 0.65, -15.),
            hit("sfx-page.wav", 93.45, 0.60, -17.),
            hit("sfx-click.wav", 114.75, 0.15, -16.),
            hit("sfx-click.wav", 115.55, 0.15, -16.),
            hit("sfx-click.wav", 116.35, 0.15, -16.),
            hit("sfx-page.wav", 159.8, 0.59, -17.),
        ])
    }

    fn render_frame<'a>(&'a self, mut frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let picture = ctx.render_scenes(&frame);
        let subtitle = if t < OPENING_LENGTH {
            render_caption(t)
        } else if t >= SHELTER_AT {
            render_caption(t - SHELTER_AT + ORIGINAL_SHELTER_AT)
        } else {
            let captions = self.captions.render(&mut frame, ctx);
            svgr!(
                <g>
                    <rect y="927" width="1920" height="153" fill={NIGHT} />
                    <path d="M148 928H1772" fill="none" stroke="#3c3731" stroke-width="1" />
                    {captions}
                </g>
            )
        };
        svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" width={WIDTH} height={HEIGHT} viewBox="0 0 1920 1080">
                {picture}
                {subtitle}
            </svg>
        )
    }
}

type Shot = for<'a> fn(Frame, &FFramesContext<'a, '_>) -> Svgr<'a>;

#[derive(Debug)]
struct Beat {
    name: &'static str,
    length: f32,
    voice_file: String,
    shot: Shot,
}

impl Beat {
    fn new(name: &'static str, length: f32, shot: Shot) -> Self {
        Self {
            name,
            length,
            voice_file: format!("vo-{name}.mp3"),
            shot,
        }
    }
}

impl Scene for Beat {
    fn name(&self) -> &'static str {
        self.name
    }

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(self.length)
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::from([AudioTrack::new(&self.voice_file, Second(VOICE_IN)..Eof).voice()])
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        (self.shot)(frame, ctx)
    }
}

fn hit(file: &str, at: f32, length: f32, gain: f32) -> AudioTrack<'_> {
    AudioTrack::new(file, Second(at)..Second(at + length)).gain_db(gain)
}

fn heading<'a>(copy: &'a str, x: f32, y: f32, size: u16, fill: &'static str) -> Svgr<'a> {
    svgr!(
        <text x={x} y={y} font-family={FONT} font-weight="700" font-size={size}
            letter-spacing="-3" fill={fill}>{copy}</text>
    )
}

fn line<'a>(copy: &'a str, x: f32, y: f32, size: u16, fill: &'static str) -> Svgr<'a> {
    svgr!(<text x={x} y={y} font-family={FONT} font-weight="500" font-size={size} fill={fill}>{copy}</text>)
}

fn label<'a>(copy: &'a str, x: f32, y: f32, fill: &'static str) -> Svgr<'a> {
    svgr!(
        <text x={x} y={y} font-family={FONT} font-weight="600" font-size="27"
            letter-spacing="2.5" fill={fill}>{copy}</text>
    )
}

fn shell<'a>(dark: bool, section: &'a str, foot: &'a str) -> Svgr<'a> {
    let (base, colour, grid) = if dark {
        (NIGHT, FAINT, "#48403a")
    } else {
        (STUDY, GREY, "#504740")
    };
    svgr!(
        <g>
            <defs>
                <radialGradient id="showcase-desk-light" cx="68%" cy="39%" r="69%">
                    <stop offset="0" stop-color="#746350" stop-opacity=".26" />
                    <stop offset=".64" stop-color="#473d36" stop-opacity=".13" />
                    <stop offset="1" stop-color="#100e0d" stop-opacity="0" />
                </radialGradient>
            </defs>
            <rect width="1920" height="1080" fill={base} />
            <rect width="1920" height="927" fill="url(#showcase-desk-light)" />
            <path d="M148 132H1772M148 855H1772" fill="none" stroke={grid} stroke-width="1" />
            <circle cx="156" cy="86" r="7" fill={if dark { AMBER } else { BRASS }} />
            {label(section, 180., 95., colour)}
            <text x="1772" y="95" text-anchor="end" font-family={FONT} font-weight="600"
                font-size="27" letter-spacing="2" fill={colour}>"TATAG-PONDO"</text>
            {line(foot, 148., 900., 27, colour)}
        </g>
    )
}

fn entrance(frame: &Frame) -> f32 {
    arrive(frame.seconds(), 0.0, 0.55)
}

fn split_title<'a>(
    frame: &Frame,
    dark: bool,
    lines: &[&'a str],
    description: &[&'a str],
) -> Svgr<'a> {
    let foreground = if dark { WHITE } else { CHALK };
    let body = if dark { FAINT } else { GREY };
    let progress = entrance(frame);
    let title = lines
        .iter()
        .enumerate()
        .map(|(i, &copy)| heading(copy, 148., 320. + 76. * i as f32, 70, foreground))
        .collect::<Vec<_>>();
    let detail = description
        .iter()
        .enumerate()
        .map(|(i, &copy)| {
            line(
                copy,
                148.,
                374. + 76. * (lines.len() - 1) as f32 + 43. * i as f32,
                32,
                body,
            )
        })
        .collect::<Vec<_>>();
    svgr!(
        <g opacity={progress} transform={Transform::translate(0., 22. * (1. - progress))}>
            {title}{detail}
        </g>
    )
}

#[derive(Clone, Copy)]
struct Crop {
    x: f32,
    y: f32,
    zoom: f32,
    wide: bool,
}

impl Crop {
    const fn wide(mut self) -> Self {
        self.wide = true;
        self
    }

    const fn new(x: f32, y: f32, zoom: f32) -> Self {
        Self {
            x,
            y,
            zoom,
            wide: false,
        }
    }
}

// All captures use a 16:10 viewport. The crop insets the real product UI into the edit.
fn screen<'a>(
    frame: &Frame,
    dark: bool,
    title: &'a str,
    crop: Crop,
    image: &ImageData<'a>,
) -> Svgr<'a> {
    let (x, y, width, height) = if crop.wide {
        (148., 160., 1624., 670.)
    } else {
        (758., 194., 1014., 600.)
    };
    let colour = if dark { "#302c29" } else { "#3d3631" };
    let dx = x - crop.x * crop.zoom;
    let dy = y + 46. - crop.y * crop.zoom;
    let progress = entrance(frame);
    svgr!(
        <g opacity={progress} transform={Transform::translate(30. * (1. - progress), 0.)}>
            <defs>
                <clipPath id="showcase-screen">
                    <rect x={x} y={y + 46.} width={width} height={height - 46.} />
                </clipPath>
                <filter id="noir-records" color-interpolation-filters="sRGB">
                    <feColorMatrix type="saturate" values=".16" />
                </filter>
            </defs>
            <rect x={x - 1.} y={y - 1.} width={width + 2.} height={height + 2.} rx="5"
                fill="#e6ded2" stroke={colour} stroke-width="3" />
            <rect x={x} y={y} width={width} height="46" fill={colour} />
            {line(title, x + 22., y + 32., 27, if dark { WHITE } else { CHALK })}
            <g clip-path="url(#showcase-screen)">
                <image href={image.href()} x={dx} y={dy} width={1440. * crop.zoom} height={900. * crop.zoom} filter="url(#noir-records)" />
            </g>
        </g>
    )
}

fn still<'a>(
    frame: &Frame,
    ctx: &FFramesContext<'a, '_>,
    dark: bool,
    title: &'a str,
    file: &'static str,
    crop: Crop,
) -> Svgr<'a> {
    let Some(image) = ctx.get_image(file) else {
        return Svgr::empty();
    };
    screen(frame, dark, title, crop, &image)
}

fn live<'a>(
    frame: &Frame,
    ctx: &FFramesContext<'a, '_>,
    dark: bool,
    title: &'a str,
    clip: Clip<'static>,
    crop: Crop,
) -> Svgr<'a> {
    let seconds = frame.seconds();
    let edge = if seconds < clip.at {
        clip.source.start
    } else {
        clip.source.end - 0.10
    };
    let Some(image) = clip.image(frame, ctx).or_else(|| {
        frame
            .video_frame_at(ctx, clip.video, edge, None)
            .map(|f| f.into_image())
    }) else {
        return Svgr::empty();
    };
    screen(frame, dark, title, crop, &image)
}

fn tunnel(t: f32) -> Svgr<'static> {
    let rings = (0..10)
        .rev()
        .map(|i| {
            let phase = (i as f32 + (t * 0.34).fract()) / 10.;
            let s = 0.11 + phase.powf(2.2) * 1.22;
            let alpha = (std::f32::consts::PI * phase).sin() * 0.33;
            svgr!(
                <g transform={format!("translate(1430 430) scale({s})")}>
                    <path d="M-442 510V-38C-442-286-244-473 0-473S442-286 442-38V510Z"
                        fill="none" stroke="#b8a58f" stroke-width="3" opacity={alpha} />
                </g>
            )
        })
        .collect::<Vec<_>>();
    svgr!(
        <g>
            <defs>
                <clipPath id="tunnel-window"><rect x="880" y="133" width="892" height="721" /></clipPath>
                <radialGradient id="tunnel-lamp">
                    <stop offset="0" stop-color="#f1c790" stop-opacity=".54" />
                    <stop offset=".24" stop-color="#79624b" stop-opacity=".45" />
                    <stop offset="1" stop-color="#161312" stop-opacity="0" />
                </radialGradient>
            </defs>
            <g clip-path="url(#tunnel-window)">
                <rect x="881" y="133" width="891" height="721" fill="#191614" />
                <ellipse cx="1430" cy="453" rx="350" ry="390" fill="url(#tunnel-lamp)" />
                {rings}
                <path d="M1122 854L1389 472H1470L1731 854M1264 854L1406 472M1595 854L1452 472"
                    fill="none" stroke="#a48d73" stroke-width="3" opacity=".62" />
                <path d="M1300 701H1556M1340 633H1508M1365 585H1492M1382 548H1475M1397 520H1463"
                    fill="none" stroke="#89735e" stroke-width="2" opacity=".44" />
            </g>
        </g>
    )
}

fn subway<'a>(frame: Frame, _: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let amount = arrive(frame.seconds(), 4.33, 4.93);
    let zero = arrive(frame.seconds(), 10.20, 10.78);
    let question = arrive(frame.seconds(), 12.82, 13.37);
    svgr!(
        <g>
            {shell(true, "METRO MANILA SUBWAY · FY2024", "Source   DBM National Expenditure Program and General Appropriations Act")}
            {tunnel(frame.seconds())}
            <g opacity={amount} transform={Transform::translate(0., 20. * (1. - amount))}>
                {heading("₱68.37B", 148., 389., 166, WHITE)}
                {label("EXECUTIVE PROPOSAL", 159., 449., FAINT)}
            </g>
            <path d="M155 489H810" fill="none" stroke="#5b4c42" stroke-width="1" />
            <g opacity={zero} transform={Transform::translate(0., 18. * (1. - zero))}>
                {heading("₱0", 148., 660., 172, AMBER)}
                {label("ENACTED REGULAR LINE", 159., 723., FAINT)}
            </g>
            <g opacity={question}>
                <path d="M895 773H1772" fill="none" stroke="#635349" stroke-width="1" />
                {line("Turn one more page.", 917., 818., 38, WHITE)}
            </g>
        </g>
    )
}

fn authority<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    let (caption, drawing) = if t < 5.9 {
        (
            "The NEP documents the proposal.",
            paper_excerpt(
                &frame,
                ctx,
                "Executive proposal · NEP 2024",
                "dbm-nep.png",
                (1100., 1320.),
                (52., 363.),
                (1.02, 0.0),
                (392., 995., 39.),
            ),
        )
    } else if t < 10.9 {
        (
            "The standby provision names the subway.",
            paper_excerpt(
                &frame,
                ctx,
                "Standby appropriation · GAA 2024",
                "dbm-standby.png",
                (1125., 1375.),
                (110., 329.),
                (1.10, 5.9),
                (456., 258., 25.),
            ),
        )
    } else {
        (
            "The amount can be traced by stage.",
            live(
                &frame,
                ctx,
                false,
                "Budget Stage Evidence",
                Clip::new("subway-stages.webm", 0.05..6.3).at(10.9),
                Crop::new(224., 112., 0.94),
            ),
        )
    };
    let caption_in = arrive(frame.seconds(), 0.3, 0.8);
    svgr!(
        <g>
            {shell(false, "BUDGET AUTHORITY", "Source   FY2024 NEP, DOTr · FY2024 GAA, Chapter XLIII")}
            {split_title(&frame, false, &["Read both", "budget records."], &["The standby chapter names", "the project in a shared pool."])}
            {drawing}
            <g opacity={caption_in}>{line(caption, 758., 834., 28, GREY)}</g>
        </g>
    )
}

fn paper_excerpt<'a>(
    frame: &Frame,
    ctx: &FFramesContext<'a, '_>,
    title: &'a str,
    file: &'static str,
    size: (f32, f32),
    crop: (f32, f32),
    motion: (f32, f32),
    highlight: (f32, f32, f32),
) -> Svgr<'a> {
    let Some(image) = ctx.get_image(file) else {
        return Svgr::empty();
    };
    let push = ((frame.seconds() - motion.1) * 0.006).clamp(0., 0.09);
    let scale = motion.0 + push;
    svgr!(
        <g opacity={entrance(frame)}>
            <defs><clipPath id="budget-excerpt"><rect x="758" y="240" width="1014" height="554" /></clipPath></defs>
            <rect x="757" y="193" width="1016" height="602" rx="5" fill="#e9e1d6" stroke="#65574c" stroke-width="2" />
            <rect x="758" y="194" width="1014" height="46" fill="#3d3631" />
            {line(title, 780., 226., 27, CHALK)}
            <g clip-path="url(#budget-excerpt)">
                <image href={image.href()} x={758. - crop.0 * scale} y={240. - crop.1 * scale}
                    width={size.0 * scale} height={size.1 * scale} />
                <rect x="762" y={240. + (highlight.0 - crop.1) * scale} width={highlight.1}
                    height={highlight.2} rx="3" fill="#e3b371" fill-opacity=".22"
                    stroke={BRASS} stroke-width="1.4" />
            </g>
        </g>
    )
}

fn release<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t >= 8.3 {
        return svgr!(
            <g>
                {shell(true, "SUBWAY CASE · RELEASE AND PAYMENT", "Source   DBM allotment listings · Project share requires signed schedules")}
                {split_title(&frame, true, &["How much", "reached the", "subway?"], &["Project share and payments", "remain unverified."])}
                {live(&frame, ctx, true, "Budget release pipeline", Clip::new("subway-releases.webm", 0.12..6.05).at(8.6),
                    Crop::new(222., 109., 0.96))}
            </g>
        );
    }
    let docs = [3.75, 4.55, 5.35].iter().enumerate().map(|(index, at)| {
        let reveal = arrive(t, *at, *at + 0.46);
        let x = 850. + (index as f32) * 133.;
        let y = 278. + (index as f32) * 52.;
        svgr!(
            <g opacity={0.27 + 0.73 * reveal} transform={Transform::translate(0., 25. * (1. - reveal))}>
                <rect x={x} y={y} width="270" height="352" rx="7" fill="#2b2523" stroke="#887361" stroke-width="2" />
                <path d={format!("M{} {}h163m-163 38h132m-132 38h150", x+49., y+175.)}
                    fill="none" stroke="#6d6157" stroke-width="2" />
                {label("JOINT ORDER", x+47., y+84., AMBER)}
            </g>
        )
    }).collect::<Vec<_>>();
    svgr!(
        <g>
            {shell(true, "SUBWAY CASE · ALLOTMENT", "Source   Department of Budget and Management allotment listings")}
            {split_title(&frame, true, &["Three joint", "allotment", "orders."], &["Each order covers", "multiple projects."])}
            {docs}
            <path d="M1420 600H1554" fill="none" stroke="#8d7460" stroke-width="2" stroke-dasharray="7 7" />
            <circle cx="1602" cy="600" r="47" fill="#352d28" stroke="#9d826b" stroke-width="2" />
            {heading("?", 1586., 623., 64, AMBER)}
        </g>
    )
}

fn scope<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    if frame.seconds() < 3.9 {
        return illustration::review_desk(frame.seconds());
    }
    if frame.seconds() >= 13.4 {
        return svgr!(
            <g>
                {shell(false, "NATIONAL BUDGET OVERSIGHT", "TATAG-PONDO · Source records open from each documented stage")}
                {split_title(&frame, false, &["Bring the", "open question", "to a hearing."], &["From local disaster funds", "to national budget records."])}
                {still(&frame, ctx, false, "Open Budget Discovery", "discovery.png", Crop::new(226., 17., 0.99))}
            </g>
        );
    }
    let stages = [
        "Proposal",
        "Appropriation",
        "Release",
        "Procurement",
        "Spending",
    ];
    let nodes = stages
        .iter()
        .enumerate()
        .map(|(i, name)| {
            let x = 183. + i as f32 * 329.;
            let selected = frame.seconds() > 7.65 + i as f32 * 0.90;
            svgr!(
                <g>
                    <circle cx={x} cy="607" r="16" fill={if selected { AMBER } else { DEEP }}
                        stroke={if selected { AMBER } else { "#76665a" }} stroke-width="2" />
                    {line(name, x - 33., 690., 38, if selected { WHITE } else { FAINT })}
                </g>
            )
        })
        .collect::<Vec<_>>();
    svgr!(
        <g>
            {shell(true, "TEAM DATUM PUTI · PUP QUEZON CITY", "Decision support for Philippine public budgets")}
            <g opacity={entrance(&frame)}>
                {heading("TATAG-PONDO", 142., 389., 150, WHITE)}
                {line("Follow a public peso through the records.", 153., 473., 46, FAINT)}
            </g>
            <path d="M181 607H1747" fill="none" stroke="#746456" stroke-width="2" />
            {nodes}
        </g>
    )
}

fn local<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t >= 10.8 {
        return svgr!(
            <g>
                {shell(false, "LOCAL DISASTER FUND PILOT · FY2023–FY2024", "Source   BLGF LDRRMF filings · FY2024 appropriation less reported expenditure")}
                {split_title(&frame, false, &["₱11.07B", "reported gap."], &["FY2024, across the", "213 recurring cases."])}
                {still(&frame, ctx, false, "Decision Overview · Published screening baseline", "local-overview.png",
                    Crop::new(222., 35., 0.95))}
            </g>
        );
    }
    let sweep = ease(frame.seconds(), 4.2, 6.6);
    let fill = (804. * (213. / 1686.) * sweep).max(0.5);
    let dots = (0..70).map(|i| {
        let x = 913. + (i % 14) as f32 * 55.;
        let y = 378. + (i / 14) as f32 * 56.;
        svgr!(<circle cx={x} cy={y} r="9" fill={if (i as f32) < (70.0 * 213. / 1686. * sweep) { BRASS } else { "#4a413b" }} />)
    }).collect::<Vec<_>>();
    svgr!(
        <g>
            {shell(false, "LOCAL DISASTER FUND PILOT · FY2023–FY2024", "Screen   Below 50% of the 70% disaster program appropriation in both years")}
            {heading("213", 144., 494., 216, BRASS)}
            {line("of 1,686 assessable LGUs", 152., 572., 48, CHALK)}
            {line("met the two-year screen.", 152., 630., 48, CHALK)}
            <g>
                {label("SHARE OF ASSESSABLE LGUS", 902., 321., GREY)}
                {dots}
                <rect x="903" y="671" width="804" height="8" rx="4" fill="#4e443d" />
                <rect x="903" y="671" width={fill} height="8" rx="4" fill={BRASS} />
                {line("12.6% of assessable LGUs", 903., 744., 34, GREY)}
            </g>
        </g>
    )
}

fn capacity<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    if frame.seconds() < 8.1 {
        let grow = ease(frame.seconds(), 1.0, 3.9);
        let covered = (804. * 0.731 * grow).max(0.5);
        return svgr!(
            <g>
                {shell(false, "LOCAL HEARING CAPACITY", "TATAG-PONDO Policy Simulator · Nationwide · 25 slots by peso gap")}
                {split_title(&frame, false, &["25 hearing", "slots."], &["Rank the cases by", "largest reported peso gap."])}
                {heading("73.1%", 896., 481., 168, BRASS)}
                <rect x="904" y="527" width="804" height="18" rx="9" fill="#4a413b" />
                <rect x="904" y="527" width={covered} height="18" rx="9" fill={BRASS} />
                {line("of the flagged peso gap", 908., 613., 43, CHALK)}
            </g>
        );
    }
    svgr!(
        <g>
            {shell(true, "LOCAL HEARING CAPACITY", "TATAG-PONDO Priority Explorer · FY2024 · Caluya, Antique")}
            {split_title(&frame, true, &["A different", "question,", "a different rank."], &["Caluya moves up when the", "gap is measured per resident."])}
            {heading("#43  →  #2", 146., 727., 87, AMBER)}
            {live(&frame, ctx, true, "Priority Explorer · Rank per resident",
                Clip::new("local-ranking.webm", 0.12..8.3).at(8.2), Crop::new(214., 140., 0.98))}
        </g>
    )
}

fn expansion<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    if frame.seconds() < 10.05 {
        svgr!(
            <g>
                {shell(true, "NATIONAL FISCAL CONTEXT", "Source   DBM dated reports · Cumulative agency allotment releases")}
                {split_title(&frame, true, &["Compare", "two dates."], &["Budget Replay shows", "how releases changed."])}
                {live(&frame, ctx, true, "Budget Replay · DPWH",
                    Clip::new("replay.webm", 0.08..7.02).at(2.2), Crop::new(222., 101., 0.97))}
            </g>
        )
    } else {
        svgr!(
            <g>
                {shell(false, "PUBLIC INFRASTRUCTURE", "Source   PhilGEPS award notices · DPWH records")}
                {split_title(&frame, false, &["Check the", "award record."], &["See the amount, office", "and source for each award."])}
                {still(&frame, ctx, false, "Public Infrastructure · Procurement evidence", "public-infra.png",
                    Crop::new(224., 23., 0.97))}
            </g>
        )
    }
}

fn ask<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    let panel = if t < 7.4 {
        live(
            &frame,
            ctx,
            false,
            "Subway case · Add to Hearing Agenda",
            Clip::new("subway-agenda.webm", 0.08..6.37).at(0.45),
            Crop::new(207., 76., 0.97),
        )
    } else {
        still(
            &frame,
            ctx,
            false,
            "Subway case · Missing Evidence & Custodian Requests",
            "subwayrequest.png",
            Crop::new(222., 96., 0.95),
        )
    };
    svgr!(
        <g>
            {shell(false, "SUBWAY CASE · HEARING REQUEST", "TATAG-PONDO · Requests are linked to the records that can answer them")}
            {split_title(&frame, false, &["Ask for", "the signed", "schedules."], &["Then reconcile the project", "ledger against payments."])}
            {panel}
        </g>
    )
}

fn packet<'a>(frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t >= 9.1 {
        return svgr!(
            <g>
                {shell(true, "PROCUREMENT FOLLOW-UP", "Example   Quezon City · Local procurement review packet")}
                {split_title(&frame, true, &["Track the", "response."], &["Record the office, due date", "and what comes back."])}
                {still(&frame, ctx, true, "Procurement review packet · Follow-up", "procurement-follow-up.png",
                    Crop::new(657., 405., 1.38))}
            </g>
        );
    }
    let wide = t >= 3.1;
    let crop = if wide {
        Crop::new(231., 75., 1.35).wide()
    } else {
        Crop::new(230., 47., 0.86)
    };
    let title = if wide {
        Svgr::empty()
    } else {
        split_title(
            &frame,
            true,
            &["Put the", "evidence in", "one packet."],
            &["Question, citations and", "records requests stay together."],
        )
    };
    svgr!(
        <g>
            {shell(true, "HEARING PACKET", "TATAG-PONDO · Printable packet and editable copy")}
            {title}
            {live(&frame, ctx, true, "Congressional & Executive Budget Oversight Packet",
                Clip::new("subway-packet.webm", 0.08..5.48).at(1.3), crop)}
        </g>
    )
}

fn pilot<'a>(frame: Frame, _: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let first = arrive(frame.seconds(), 0.7, 1.3);
    let next = arrive(frame.seconds(), 3.2, 3.85);
    let checks = arrive(frame.seconds(), 7.0, 7.55);
    svgr!(
        <g>
            {shell(false, "PROPOSED PILOT", "Team Datum Puti · Polytechnic University of the Philippines, Quezon City Campus")}
            {heading("Put it to work before the next budget.", 146., 308., 76, CHALK)}
            <path d="M148 407H1772" fill="none" stroke="#51463d" stroke-width="2" />
            <g opacity={first} transform={Transform::translate(0., 24. * (1. - first))}>
                {label("LOCAL", 151., 471., BRASS)}
                {heading("One local budget", 148., 585., 64, CHALK)}
                {heading("cycle.", 148., 656., 64, CHALK)}
            </g>
            <g opacity={next} transform={Transform::translate(0., 24. * (1. - next))}>
                <path d="M961 407V691" fill="none" stroke="#51463d" stroke-width="2" />
                {label("NATIONAL", 1022., 471., BRASS)}
                {heading("One records", 1019., 585., 64, CHALK)}
                {heading("reconciliation case.", 1019., 656., 64, CHALK)}
            </g>
            <g opacity={checks}>
                <rect x="148" y="737" width="1624" height="83" rx="4" fill="#2a2420" />
                {label("MEASURE", 174., 790., BRASS)}
                {line("Requests fulfilled in full", 430., 791., 34, CHALK)}
                {line("Time to resolution", 1138., 791., 34, CHALK)}
            </g>
        </g>
    )
}
