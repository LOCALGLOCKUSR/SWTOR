//! Class, role and faction icons read from the player's own SWTOR install. They are never redistributed.

use crate::{catalog::CATALOG, config::write_atomic, game};
use flate2::read::ZlibDecoder;
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{self, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};

/// Bob Jenkins lookup3 hashlittle2, as (pc, pb).
fn hashlittle2(data: &[u8]) -> (u32, u32) {
    let start = 0xdead_beef_u32.wrapping_add(data.len() as u32);
    let (mut a, mut b, mut c) = (start, start, start);
    let word = |chunk: &[u8], at: usize| (0..4).fold(0_u32, |value, i| value | u32::from(*chunk.get(at + i).unwrap_or(&0)) << (8 * i));
    let mut rest = data;
    while rest.len() > 12 {
        a = a.wrapping_add(word(rest, 0));
        b = b.wrapping_add(word(rest, 4));
        c = c.wrapping_add(word(rest, 8));
        a = a.wrapping_sub(c) ^ c.rotate_left(4);
        c = c.wrapping_add(b);
        b = b.wrapping_sub(a) ^ a.rotate_left(6);
        a = a.wrapping_add(c);
        c = c.wrapping_sub(b) ^ b.rotate_left(8);
        b = b.wrapping_add(a);
        a = a.wrapping_sub(c) ^ c.rotate_left(16);
        c = c.wrapping_add(b);
        b = b.wrapping_sub(a) ^ a.rotate_left(19);
        a = a.wrapping_add(c);
        c = c.wrapping_sub(b) ^ b.rotate_left(4);
        b = b.wrapping_add(a);
        rest = &rest[12..];
    }
    if rest.is_empty() {
        return (c, b);
    }
    a = a.wrapping_add(word(rest, 0));
    b = b.wrapping_add(word(rest, 4));
    c = c.wrapping_add(word(rest, 8));
    c = (c ^ b).wrapping_sub(b.rotate_left(14));
    a = (a ^ c).wrapping_sub(c.rotate_left(11));
    b = (b ^ a).wrapping_sub(a.rotate_left(25));
    c = (c ^ b).wrapping_sub(b.rotate_left(16));
    a = (a ^ c).wrapping_sub(c.rotate_left(4));
    b = (b ^ a).wrapping_sub(a.rotate_left(14));
    c = (c ^ b).wrapping_sub(b.rotate_left(24));
    (c, b)
}

pub fn path_hash(resource: &str) -> u64 {
    let (low, high) = hashlittle2(resource.replace('\\', "/").to_lowercase().as_bytes());
    u64::from(high) << 32 | u64::from(low)
}

#[derive(Clone, Copy, Debug)]
struct Entry {
    offset: u64,
    packed: usize,
    size: usize,
    compressed: bool,
}

/// One .tor archive (MYP format).
struct Archive {
    file: PathBuf,
    entries: HashMap<u64, Entry>,
}

fn invalid(message: &str) -> io::Error {
    io::Error::new(io::ErrorKind::InvalidData, message)
}
fn u16_at(data: &[u8], at: usize) -> u16 {
    u16::from_le_bytes([data[at], data[at + 1]])
}
fn u32_at(data: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([data[at], data[at + 1], data[at + 2], data[at + 3]])
}
fn u64_at(data: &[u8], at: usize) -> u64 {
    u64::from(u32_at(data, at)) | u64::from(u32_at(data, at + 4)) << 32
}

/// No icon comes close to this size: a larger one means a damaged archive.
const MAX_BYTES: usize = 64 << 20;

impl Archive {
    fn open(path: PathBuf) -> io::Result<Self> {
        const ROW: usize = 34;
        let mut file = File::open(&path)?;
        let mut head = [0; 28];
        file.read_exact(&mut head)?;
        if &head[..3] != b"MYP" {
            return Err(invalid("Not a TOR archive"));
        }
        let mut entries = HashMap::new();
        let mut next = u64_at(&head, 12);
        let mut tables = 0;
        while next > 0 {
            tables += 1;
            if tables > 10_000 {
                return Err(invalid("Damaged TOR archive"));
            }
            file.seek(SeekFrom::Start(next))?;
            let mut table_head = [0; 12];
            file.read_exact(&mut table_head)?;
            let rows = u32_at(&table_head, 0) as usize;
            if rows * ROW > MAX_BYTES {
                return Err(invalid("Damaged TOR archive"));
            }
            next = u64_at(&table_head, 4);
            let mut table = vec![0; rows * ROW];
            file.read_exact(&mut table)?;
            for row in table.as_chunks::<ROW>().0.iter().filter(|row| u64_at(*row, 0) != 0) {
                let compressed = u16_at(row, 32) != 0;
                let size = u32_at(row, 16) as usize;
                entries.insert(u64_at(row, 20), Entry {
                    offset: u64_at(row, 0) + u64::from(u32_at(row, 8)),
                    packed: if compressed { u32_at(row, 12) as usize } else { size },
                    size,
                    compressed,
                });
            }
        }
        Ok(Self { file: path, entries })
    }

    fn read(&self, entry: Entry) -> io::Result<Vec<u8>> {
        if entry.packed > MAX_BYTES || entry.size > MAX_BYTES {
            return Err(invalid("File too large"));
        }
        let mut file = File::open(&self.file)?;
        file.seek(SeekFrom::Start(entry.offset))?;
        let mut data = vec![0; entry.packed];
        file.read_exact(&mut data)?;
        if !entry.compressed {
            return Ok(data);
        }
        let mut out = Vec::with_capacity(entry.size);
        if data.starts_with(&[0x28, 0xb5, 0x2f, 0xfd]) {
            let decoder = ruzstd::decoding::StreamingDecoder::new(&data[..]).map_err(io::Error::other)?;
            decoder.take(MAX_BYTES as u64).read_to_end(&mut out)?;
        } else {
            ZlibDecoder::new(&data[..]).take(MAX_BYTES as u64).read_to_end(&mut out)?;
        }
        Ok(out)
    }
}

pub struct Image {
    pub width: usize,
    pub height: usize,
    pub rgba: Vec<u8>,
}

impl Image {
    pub fn from_dds(dds: &[u8]) -> io::Result<Self> {
        use texpresso::Format;
        if dds.len() < 128 || !dds.starts_with(b"DDS ") {
            return Err(invalid("Not a DDS image"));
        }
        let (height, width) = (u32_at(dds, 12) as usize, u32_at(dds, 16) as usize);
        if width == 0 || height == 0 || width > 4096 || height > 4096 {
            return Err(invalid("Invalid image size"));
        }
        let (format, start) = match &dds[84..88] {
            b"DXT1" => (Some(Format::Bc1), 128),
            b"DXT3" => (Some(Format::Bc2), 128),
            b"DXT5" => (Some(Format::Bc3), 128),
            b"DX10" if dds.len() >= 148 => match u32_at(dds, 128) {
                70..=72 => (Some(Format::Bc1), 148),
                73..=75 => (Some(Format::Bc2), 148),
                76..=78 => (Some(Format::Bc3), 148),
                _ => return Err(invalid("Unsupported DDS format")),
            },
            [0, 0, 0, 0] if u32_at(dds, 88) == 32 => (None, 128),
            _ => return Err(invalid("Unsupported DDS format")),
        };
        let mut rgba = vec![0; width * height * 4];
        let needed = format.map_or(rgba.len(), |format| format.compressed_size(width, height));
        let data = dds.get(start..start + needed).ok_or_else(|| invalid("Incomplete DDS image"))?;
        match format {
            Some(format) => format.decompress(data, width, height, &mut rgba),
            None => {
                for (to, from) in rgba.as_chunks_mut::<4>().0.iter_mut().zip(data.as_chunks::<4>().0) {
                    to.copy_from_slice(&[from[2], from[1], from[0], from[3]]);
                }
            }
        }
        Ok(Self { width, height, rgba })
    }

    /// Draws `front` over this image.
    fn blend(mut self, front: &Self) -> Option<Self> {
        if (self.width, self.height) != (front.width, front.height) {
            return None;
        }
        for (back, front) in self.rgba.as_chunks_mut::<4>().0.iter_mut().zip(front.rgba.as_chunks::<4>().0) {
            let alpha = f32::from(front[3]) / 255.0;
            for i in 0..3 {
                back[i] = (f32::from(front[i]) * alpha + f32::from(back[i]) * (1.0 - alpha)).round() as u8;
            }
            back[3] = (f32::from(front[3]) + f32::from(back[3]) * (1.0 - alpha)).round() as u8;
        }
        Some(self)
    }

    pub fn png(&self) -> io::Result<Vec<u8>> {
        let mut out = Vec::new();
        let mut encoder = png::Encoder::new(&mut out, self.width as u32, self.height as u32);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.write_header().and_then(|mut writer| writer.write_image_data(&self.rgba)).map_err(io::Error::other)?;
        Ok(out)
    }
}

fn sources(name: &str) -> Vec<String> {
    let faction = |short: &str, long: &str| {
        [
            format!("heraldry/icon/fg_{long}logo"),
            format!("heraldry/icon/bg_{long}logo"),
            format!("heraldry/icon/icon_{}logo_a", if short == "emp" { "imp" } else { short }),
            format!("icons/smallbutton/ico_faction_{short}"),
            format!("icons/smallbutton/ico_{short}"),
        ]
        .map(|file| format!("/resources/gfx/{file}.dds"))
        .to_vec()
    };
    match name {
        "empire" => faction("emp", "emp"),
        "republic" => faction("rep", "rep"),
        "tank" | "heal" | "dps" => vec![format!("/resources/gfx/icons/character/role_{name}.dds")],
        _ => {
            let disciplines = CATALOG.disciplines.iter().map(|item| (&item.icon, &item.source));
            let styles = CATALOG.styles.iter().map(|item| (&item.icon, &item.source));
            disciplines.chain(styles).filter(|(icon, _)| *icon == name).map(|(_, source)| source.clone()).take(1).collect()
        }
    }
}

pub struct Icons {
    cache: PathBuf,
    game: Option<PathBuf>,
    archives: Vec<Archive>,
}

impl Icons {
    pub fn new(dir: &Path) -> Self {
        Self { cache: dir.join("game-icons-v2"), game: None, archives: Vec::new() }
    }

    fn load(&mut self, swtor: &Path) {
        if self.game.as_deref() == Some(swtor) {
            return;
        }
        self.game = Some(swtor.to_owned());
        let list = |dir: Option<PathBuf>, prefix: &str| -> Vec<PathBuf> {
            let mut files: Vec<PathBuf> = dir
                .and_then(|dir| fs::read_dir(dir).ok())
                .into_iter()
                .flatten()
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| {
                    let name = path.file_name().unwrap_or_default().to_string_lossy().to_lowercase();
                    name.starts_with(prefix) && name.ends_with(".tor")
                })
                .collect();
            files.sort();
            files
        };
        let mut files = list(game::install_root(swtor).map(|root| root.join("Assets")), "swtor_main_gfx_assets_");
        files.extend(list(swtor.parent().map(Path::to_owned), "main_gfx_"));
        self.archives = files.into_iter().filter_map(|file| Archive::open(file).ok()).collect();
    }

    fn image(&self, resource: &str) -> Option<Image> {
        let hash = path_hash(resource);
        self.archives.iter().find_map(|archive| {
            let entry = *archive.entries.get(&hash)?;
            Image::from_dds(&archive.read(entry).ok()?).ok()
        })
    }

    /// PNG of a game icon, or nothing when the game or the icon is missing.
    pub fn png(&mut self, name: &str, swtor: Option<&Path>) -> Option<Vec<u8>> {
        // Only known names have sources, so `name` cannot point to another file.
        let sources = sources(name);
        if sources.is_empty() {
            return None;
        }
        let cached = self.cache.join(format!("{name}.png"));
        if let Ok(png) = fs::read(&cached) {
            return Some(png);
        }
        self.load(swtor?);
        let layers = (sources.len() > 1).then(|| self.image(&sources[1])?.blend(&self.image(&sources[0])?)).flatten();
        let png = layers.or_else(|| sources.iter().find_map(|source| self.image(source)))?.png().ok()?;
        let _ = write_atomic(&cached, &png);
        Some(png)
    }
}
