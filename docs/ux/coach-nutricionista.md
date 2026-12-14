# Entrenador y nutricionista completo — estudio (2026-12-14)

Pedido del usuario: «esta app debe ser fácil de usar y completa; quiero una app que me haga de entrenador y de
nutricionista». Patrón común de las mejores apps (MacroFactor, RP Hypertrophy, JuggernautAI, Fitbod, Whoop,
Hevy, Yazio): **la app propone un cambio concreto, el usuario pulsa Aceptar, y el ajuste llega solo.**
Todo sigue con reglas, sin llamadas de pago desde el servidor.

## Huecos

| Trabajo | Estado | Dónde |
|---|---|---|
| Planificar la semana | Hecho | `coaching/plan.py`, `routines/plan_sync.py` |
| Progresar cargas | Solo al regenerar el plan; no sugiere serie a serie | `coaching/strength.py` |
| La fatiga del día cambia la sesión | Parcial: `readiness.py` no llega a `today.py` | `coaching/readiness.py` |
| Lesión | Hecho (cambia por otro del mismo patrón) | `coaching/plan.py` |
| Combates / pesaje | Parcial: cuenta atrás y bloqueos, sin fases de campamento | `weigh_in.py`, `combat.py` |
| Calorías según la tendencia del peso | Hecho, pero tarda 4 semanas | `review.py`, `trend.py` |
| El menú se adapta a lo comido | Falta | `menus.py` |
| Registro rápido | Parcial: sin «como ayer» ni «lo de siempre» | `nutrition/add` |
| Rendir cuentas | Parcial: 4 avisos fijos, sin rachas | `notifications/reminders.py` |
| Revisión semanal en un toque | Parcial: hay que ir a `/training/review` | `review_views.py` |

## Top 10 (impacto / esfuerzo)

1. **Revisión semanal aceptable en un toque desde Hoy** (S): una tarjeta con el cambio y un botón.
2. **Sesión de hoy según cómo estás** (M): «Normal / Suave / Descanso». Solo puede bajar la intensidad, nunca subirla.
3. **Aviso del entreno a tu hora y «te falta X esta semana»** (S).
4. **Peso y repeticiones de la siguiente serie sugeridos al terminar cada serie** (M).
5. **«Como ayer» y «Mis habituales» en un toque** (S).
6. **Menú que se reajusta con lo comido** (M), sin bajar de los suelos calóricos.
7. **Rachas suaves de semanas con registro y resumen semanal** (S). Nunca empujan a entrenar con lesión o golpe.
8. **Dos preguntas tras la sesión que ajustan las series de la semana siguiente** (M), dentro de los topes que ya existen.
9. **Fases de campamento de combate** (M). Riesgo alto: el corte de peso sigue conservador y basado en evidencia, y nada para menores ni con señales de TCA.
10. **La lista de la compra suma lo repetido y deja marcar lo comprado** (S).

## Fuentes

- https://help.macrofactorapp.com/en/articles/222-how-does-macrofactor-make-adjustments-for-a-weight-gain-or-weight-loss-goal
- https://macrofactor.com/macrofactors-algorithms-and-core-philosophy/
- https://help.macrofactorapp.com/en/articles/215-how-to-log-food-in-macrofactor
- https://www.sensai.fit/blog/juggernaut-ai-vs-rp-hypertrophy-vs-alpha-progression-2026 (secundaria)
- https://fitbod.me/blog/how-fitbods-ai-knows-exactly-when-you-should-lift-heavier-and-when-to-recover/
- https://www.whoop.com/thelocker/strain-coach
- https://www.hevyapp.com/features/track-workouts/
- https://apps.apple.com/us/app/yazio-calorie-counter-app/id946099227
