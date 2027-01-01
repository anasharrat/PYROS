"""Prepare three small Algeria clips from public rasters. Runs outside the app."""
import base64
import gzip
import io
import json
import math
import subprocess
import tempfile
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "cache"
DEM = "https://s3.amazonaws.com/elevation-tiles-prod/skadi/N36/N36E004.hgt.gz"
COVER = ("https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
         "ESA_WorldCover_10m_2021_v200_N36E003_Map.tif")
SITES = [("Akfadou", 36.68, 4.57), ("Yakouren", 36.73, 4.45),
         ("Djurdjura", 36.47, 4.16)]
N, STEP, SCALE = 240, 50, 6


def fetch(name, url):
    dest = CACHE / name
    if not dest.exists():
        print("Fetching", name)
        urlretrieve(url, dest)
    return dest


def weather(name, lat, lon):
    url = (f"https://archive-api.open-meteo.com/v1/archive?latitude={lat}&longitude={lon}"
           "&start_date=2023-07-24&end_date=2023-07-25&hourly=temperature_2m,"
           "relative_humidity_2m,wind_speed_10m,wind_direction_10m")
    obj = json.loads(fetch(name.lower()+".json", url).read_text())
    fields = obj["hourly"]
    return dict(source=url, grid=[obj["latitude"], obj["longitude"]],
                samples=[dict(time=fields["time"][i], temp=fields["temperature_2m"][i],
                              rh=fields["relative_humidity_2m"][i],
                              wind=fields["wind_speed_10m"][i],
                              bearing=(fields["wind_direction_10m"][i]+180) % 360)
                         for i in range(0, 48)])


def shade(z, land):
    """Illustrative hillshade. Lighting, contour ink and grain are display-only."""
    rng = np.random.default_rng(901)
    colors = np.full((101, 3), [92, 86, 69])
    colors[[10,20,30,40,50,60,70,80,90,95,100]] = [
        [47,70,57], [79,89,65], [115,112,77], [141,124,87], [165,152,132],
        [134,127,110], [194,199,202], [32,80,98], [64,99,92], [56,86,73], [108,109,78]]
    noise = rng.normal(size=z.shape)
    detail = gaussian_filter(noise, 0.54)*2.2 + gaussian_filter(noise, 3)*5
    y, x = np.gradient(gaussian_filter(z, 1.4), STEP/SCALE)
    light = (0.47 + 1.8*x + 1.2*y)/np.sqrt(1+5*(x*x+y*y))
    relief = np.clip((z-gaussian_filter(z, 22))/65, -0.4, 0.4)
    factor = np.clip(0.81 + 0.61*light + relief, 0.23, 1.95)
    factor *= np.clip(1+detail*np.where(land == 10, .19, .11), .55, 1.58)
    rgb = colors[land]*factor[...,None]+[2, 6, 8]
    lines = np.minimum(z%50, 50-z%50)
    rgb += (np.clip(1-lines/2.1, 0, 1)*24)[...,None]
    out = io.BytesIO()
    Image.fromarray(rgb.clip(0,255).astype('uint8')).save(out, "WEBP", quality=89)
    return "data:image/webp;base64,"+base64.b64encode(out.getvalue()).decode()


def site(name, lat, lon):
    dy, dx = STEP/110980, STEP/(111320*math.cos(math.radians(lat)))
    heights = np.frombuffer(gzip.decompress(fetch("dem.gz", DEM).read_bytes()),
                            dtype=">i2").reshape(3601, 3601)
    def sample(size):
        p = (np.arange(size)+.5)*N/size-N/2
        ij = np.meshgrid((37-lat+p*dy)*3600, (lon-4+p*dx)*3600, indexing="ij")
        return map_coordinates(heights, ij, order=1, output=float)

    high = N*SCALE
    box = [lon-dx*N/2, lat+dy*N/2, lon+dx*N/2, lat-dy*N/2]
    with tempfile.TemporaryDirectory() as tmp:
        clip = Path(tmp)/"clip.tif"
        subprocess.run(["gdal_translate","-q","-projwin", *map(str,box),"-outsize",
                        str(high),str(high),"-r","near",str(fetch("cover.tif",COVER)),
                        str(clip)],check=True)
        classes = np.array(Image.open(clip))
    cells = classes.reshape(N,SCALE,N,SCALE)
    codes = np.unique(classes)
    mode = codes[np.array([(cells==c).sum(axis=(1,3)) for c in codes]).argmax(axis=0)]
    z = sample(N).round().astype("<i2")
    assert z.min() > -100 and z.max() < 3000 and not (mode == 0).any()
    print(name, z.min(), z.max(), np.unique(mode,return_counts=True),mode[120,120])
    return dict(name=name,lat=lat,lon=lon,dx=dx,dy=dy,n=N,step=STEP,
                weather=weather(name,lat,lon), texture=shade(sample(high),classes),
                height=base64.b64encode(z.tobytes()).decode(),
                cover=base64.b64encode(mode.tobytes()).decode())


if __name__ == "__main__":
    CACHE.mkdir(exist_ok=True)
    data = [site(*s) for s in SITES]
    (ROOT/"data/sites.js").write_text("const sites = "+json.dumps(data,separators=(',',':'))+
        ";\nif(typeof module!=='undefined')module.exports=sites;\n")
