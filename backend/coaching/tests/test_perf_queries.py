"""Presupuesto de consultas SQL de los GET de la primera apertura (`/coach/today`, `/coach/menu`,
objetivos...). En Neon cada consulta paga la latencia de red: el número no debe crecer con los datos."""
import json
from datetime import datetime, time as dtime, timedelta, timezone as tz

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext

from activities.models import Activity
from profiles.models import BiometricsLog

from .helpers import TODAY, client_for, fix_today, make_user
from .menu_fixtures import schema1

pytestmark = pytest.mark.django_db

API = "/api/v1/"
GETS = ["coach/today", "coach/menu", "coach/safety", "coach/targets", "coach/weigh-in", "coach/trend",
        "coach/screening", "me/profile", "me/biometrics", "me"]


def _seed(user, client, days: int, bios: int, acts: int):
    raw = json.dumps(schema1(start=TODAY - timedelta(days=1), days=days)).encode()
    with fix_today():
        r = client.post(API + "coach/menu/import", {"file": SimpleUploadedFile("m.json", raw)}, format="multipart")
    assert r.status_code in (200, 201), r.content
    for i in range(bios):
        BiometricsLog.objects.create(profile=user.profile, weight_kg=70 + i * 0.1,
                                     timestamp=datetime.combine(TODAY - timedelta(days=i + 1), dtime(8), tzinfo=tz.utc))
    for i in range(acts):
        Activity.objects.create(profile=user.profile, kind=Activity.Kind.SPORT,
                                started_at=datetime.combine(TODAY - timedelta(days=i % 20), dtime(9), tzinfo=tz.utc),
                                duration_sec=3600)


# Tope de consultas por GET (con unas pocas de margen sobre lo medido). Si sube, alguien añadió un
# bucle con consultas o repite una lectura: arréglalo en vez de subir el tope.
BUDGET = {
    "coach/today": 16, "coach/menu": 30, "coach/safety": 10, "coach/targets": 14, "coach/weigh-in": 7,
    "coach/trend": 12, "coach/screening": 4, "me/profile": 6, "me/biometrics": 7, "me": 2,
}


def measure(client):
    out = {}
    with fix_today():
        for path in GETS:
            client.get(API + path)  # calienta cachés de proceso
            with CaptureQueriesContext(connection) as ctx:
                resp = client.get(API + path)
            assert resp.status_code == 200, (path, resp.content)
            out[path] = len(ctx)
    return out


def test_first_open_gets_stay_within_query_budget_and_do_not_grow_with_data():
    counts = {}
    for name, args in (("small", (1, 1, 1)), ("big", (7, 60, 200))):
        user = make_user()
        client = client_for(user)
        _seed(user, client, *args)
        counts[name] = measure(client)
    for path in GETS:
        assert counts["big"][path] <= BUDGET[path], (path, counts["big"][path], BUDGET[path])
        # Mismos pedidos con 7 días de menú, 60 pesos y 200 actividades: ni una consulta de más.
        assert counts["big"][path] <= counts["small"][path] + 1, (path, counts)
