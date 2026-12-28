"""Image/PDF upload -> layer geometry -> DXF tests. No external service is called."""
from io import BytesIO, StringIO
import base64
import xml.etree.ElementTree as ET
import ezdxf
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from backend.main import app
from backend import trace_ai, trace_input

client = TestClient(app)
binary = {"Content-Type": "application/octet-stream"}


def plan(format="PNG"):
    im = Image.new("RGB",(1024,880),"white")
    p = ImageDraw.Draw(im)
    p.line([(150,140),(150,650),(795,650),(795,350),(605,350),(605,140),(150,140)],
           width=18,fill="black")
    p.line([(385,140),(385,365)],width=16,fill="black")
    for y in [415,422,429,436]:
        p.line([(470,y),(667,y)],width=2,fill="black")
    data = BytesIO()
    im.save(data,format=format)
    return data.getvalue()


def send(path, content, **params):
    return client.post("/api/trace/"+path,params=params,headers=binary,content=content)


@pytest.mark.parametrize('fmt', ['PNG','WEBP','JPEG','PDF'])
def test_restore(fmt):
    raw = plan(fmt)
    r = send('preview',raw)
    assert r.status_code == 200
    src = r.json()
    assert src["pages"] == 1 and src['image'].startswith('data:image/jpeg;base64,')
    left,top,right,bottom = src['box']
    assert .1<left<.2 and .7<right<.9
    r = send('run',raw,box=','.join(map(str,src['box'])),mm=8100,span=.6)
    assert r.status_code==200, r.text[:125]
    data = r.json()
    assert not data['model'] and data['counts']['wall'] and data['counts']['window']
    assert '<image' not in data['svg'] and '<script' not in data['svg']
    assert {g.attrib['data-layer'] for g in ET.fromstring(data['svg'])}==set(data['counts'])
    drawing = data['drawing']
    assert abs(8100*(right-left)/.6 - drawing['width']*drawing['mmPerPixel'])<25
    # Large notch at the NE corner must not be replaced by a rectangular envelope.
    vertices = [list(zip(p[0][::2],p[0][1::2])) for p in drawing['paths']['wall']]
    assert not any(x>1200 and y<160 for v in vertices for x,y in v)
    exported = client.post('/api/trace/export',json=drawing)
    assert exported.status_code==200
    doc = ezdxf.read(StringIO(exported.content.decode()))
    assert not doc.audit().errors and doc.units==4
    assert not doc.modelspace().query("IMAGE")


def test_optional_ai_receives_only_crop_and_known_candidates(monkeypatch):
    seen = []
    async def classify(model, items, image):
        assert model.provider=='deepseek' and model.key=='test-credential'
        jpeg = Image.open(BytesIO(base64.b64decode(image.split(',')[1])))
        assert max(jpeg.size)==1400 and jpeg.height<jpeg.width
        seen.extend(items)
        return {i['id']:'detail' for i in items}
    monkeypatch.setattr(trace_ai,"classify", classify)
    raw = plan()
    params={'box':'.1,.1,.9,.7'}
    free=send('run',raw,**params).json()
    assert free['counts']['window'] and not seen
    h={**binary,"Authorization":"Bearer test-credential","x-lino-provider":"deepseek",
       "x-lino-model":"deepseek-flash"}
    r=client.post('/api/trace/run?ai=1',content=raw,headers=h)
    assert r.status_code==200 and 'test-credential' not in r.text
    assert seen and r.json()['model']=='deepseek-flash' and not r.json()['counts']['window']


@pytest.mark.parametrize('args',[
    {'box':'nan,0,1,1'}, {'box':'.5,0,.1,1'}, {'box':'0,0,.01,1'},
    {'page':2}, {'mm':7000,'span':0}, {'box':'0,0,.9'},
    {'mm':-1}, {'page':0}, {'span':1.1},
])
def test_limits(args):
    assert send('run',plan(),**args).status_code==422


@pytest.mark.parametrize('raw',[b'',b'%PDF-1.7',b'bad',b'\x89PNG\r\n\x1a\n'])
def test_corrupt_files(raw):
    assert send('preview',raw).status_code==422


def test_no_blank_relayout():
    buf=BytesIO()
    Image.new('RGB',(640,480),'white').save(buf,'PNG')
    assert send('run',buf.getvalue()).status_code==422
    assert client.post('/api/trace/run',json={}).status_code==415
    assert client.post('/api/trace/export',json={}).status_code==422
    assert client.post('/api/trace/preview',content=plan(),headers={
        **binary,'Origin':'https://external.invalid'}).status_code==403
    assert client.post('/api/trace/run',content=b'x',headers={
        **binary,'Content-Length':str(trace_input.MAX_BYTES+1)}).status_code==413
