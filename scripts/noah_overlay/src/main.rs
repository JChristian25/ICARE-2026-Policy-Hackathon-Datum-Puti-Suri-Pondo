use i_overlay::core::fill_rule::FillRule;
use i_overlay::core::overlay_rule::OverlayRule;
use i_overlay::float::overlay::FloatOverlay;
use i_overlay::float::slice::FloatSlice;
use std::io::{self, BufReader, BufWriter, Read, Write};

type Ring = Vec<[f64; 2]>;

fn read_u32(input: &mut impl Read) -> io::Result<u32> {
    let mut value = [0; 4];
    input.read_exact(&mut value)?;
    Ok(u32::from_le_bytes(value))
}

fn write_u32(output: &mut impl Write, value: usize) -> io::Result<()> {
    let value =
        u32::try_from(value).map_err(|error| io::Error::new(io::ErrorKind::InvalidData, error))?;
    output.write_all(&value.to_le_bytes())
}

fn read_rings(input: &mut impl Read) -> io::Result<[Vec<Ring>; 3]> {
    let mut levels = [Vec::new(), Vec::new(), Vec::new()];
    let mut coordinates = Vec::new();
    for _ in 0..read_u32(input)? {
        let level = read_u32(input)?;
        if !(1..=3).contains(&level) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidData,
                "Invalid hazard severity",
            ));
        }
        let vertices = read_u32(input)? as usize;
        coordinates.resize(vertices * 16, 0);
        input.read_exact(&mut coordinates)?;
        levels[level as usize - 1].push(
            coordinates
                .as_chunks::<16>()
                .0
                .iter()
                .map(|pair| {
                    [
                        f64::from_le_bytes(pair[..8].try_into().unwrap()),
                        f64::from_le_bytes(pair[8..].try_into().unwrap()),
                    ]
                })
                .collect(),
        );
    }
    Ok(levels)
}

fn write_polygons(output: &mut impl Write, polygons: Vec<Vec<Ring>>) -> io::Result<()> {
    write_u32(output, polygons.len())?;
    for polygon in polygons {
        let size = 9 + polygon
            .iter()
            .map(|ring| 4 + (ring.len() + 1) * 16)
            .sum::<usize>();
        write_u32(output, size)?;
        output.write_all(&[1, 3, 0, 0, 0])?; // Little-endian Polygon WKB
        write_u32(output, polygon.len())?;
        for ring in polygon {
            write_u32(output, ring.len() + 1)?;
            for point in ring.iter().chain(ring.first()) {
                output.write_all(&point[0].to_le_bytes())?;
                output.write_all(&point[1].to_le_bytes())?;
            }
        }
    }
    Ok(())
}

fn cutting_lines(rings: &[Ring]) -> Vec<Ring> {
    const CELL_WIDTH: f64 = 0.02;
    let mut west = f64::INFINITY;
    let mut east = f64::NEG_INFINITY;
    let mut south = f64::INFINITY;
    let mut north = f64::NEG_INFINITY;
    for [x, y] in rings.iter().flatten().copied() {
        west = west.min(x);
        east = east.max(x);
        south = south.min(y);
        north = north.max(y);
    }
    let vertical =
        ((west / CELL_WIDTH).ceil() as i32..=(east / CELL_WIDTH).floor() as i32).map(|cell| {
            let x = f64::from(cell) * CELL_WIDTH;
            vec![[x, south - CELL_WIDTH], [x, north + CELL_WIDTH]]
        });
    let horizontal = ((south / CELL_WIDTH).ceil() as i32..=(north / CELL_WIDTH).floor() as i32)
        .map(|cell| {
            let y = f64::from(cell) * CELL_WIDTH;
            vec![[west - CELL_WIDTH, y], [east + CELL_WIDTH, y]]
        });
    vertical.chain(horizontal).collect()
}

fn main() -> io::Result<()> {
    let partition = std::env::args().any(|arg| arg == "--partition");
    let levels = read_rings(&mut BufReader::new(io::stdin().lock()))?;
    let mut output = BufWriter::new(io::stdout().lock());
    // Oppositely oriented shells and holes give set-union semantics under NonZero.
    let mut cumulative = Vec::new();
    for mut rings in levels.into_iter().rev() {
        cumulative.append(&mut rings);
        let polygons = if cumulative.is_empty() {
            Vec::new()
        } else {
            // Partition large unions inside the overlay to bound polygon complexity
            // before clipping against individual LGUs. The cuts add no hazard area.
            let cuts = if partition {
                cutting_lines(&cumulative)
            } else {
                Vec::new()
            };
            if cuts.is_empty() {
                FloatOverlay::<[f64; 2], i64>::from_subj(&cumulative)
                    .overlay(OverlayRule::Subject, FillRule::NonZero)
            } else {
                cumulative.slice_by_as::<i64>(&cuts, FillRule::NonZero)
            }
        };
        write_polygons(&mut output, polygons)?;
    }
    output.flush()
}
