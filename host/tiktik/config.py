"""tiktik.yaml: schema and loader."""

from __future__ import annotations

from pathlib import Path
from typing import Annotated, Literal, Optional, Union

import yaml
from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, WithJsonSchema, model_validator

from .units import parse_duration

Duration = Annotated[
    int,
    BeforeValidator(parse_duration),
    WithJsonSchema({"type": "string", "pattern": r"^\d+(\.\d+)?\s*(ns|us|µs|ms|s)$"}),
]

BLOCKED_STATES = ("MUTEX", "SEM", "CONDVAR", "SEND", "REPLY")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class ThreadStateSel(Strict):
    thread: str
    state: str


class EventSel(Strict):
    """Selects points in time: a named user mark, or a thread entering a state."""

    mark: Optional[str] = None
    thread_state: Optional[ThreadStateSel] = None

    @model_validator(mode="after")
    def _exactly_one(self) -> "EventSel":
        if (self.mark is None) == (self.thread_state is None):
            raise ValueError("give exactly one of: mark, thread_state")
        return self


class ContractBase(Strict):
    id: str
    description: str = ""


class Latency(ContractBase):
    type: Literal["latency"]
    from_: EventSel = Field(alias="from")
    to: EventSel
    max: Duration


class Period(ContractBase):
    type: Literal["period"]
    thread: str
    every: Duration
    jitter: Duration


class MaxBlocked(ContractBase):
    type: Literal["max_blocked"]
    thread: str
    states: list[str] = list(BLOCKED_STATES)
    max: Duration


class NoPriorityInversion(ContractBase):
    type: Literal["no_priority_inversion"]
    thread: str
    max: Duration


class CpuBudget(ContractBase):
    type: Literal["cpu_budget"]
    thread: str
    max_percent: float = Field(gt=0, le=100)
    window: Duration


Contract = Annotated[
    Union[Latency, Period, MaxBlocked, NoPriorityInversion, CpuBudget],
    Field(discriminator="type"),
]


class Target(Strict):
    name: str = "target"
    host: str = "auto"
    image_dir: Optional[str] = None
    user: str = "root"
    virtual: bool = False
    agent_path: str = "/data/tiktik/tiktik-agent"
    # Run `tiktik-agent serve` (the /dev/tiktik resource manager) and capture through it.
    # False: capture with `tiktik-agent capture` over ssh, as before.
    resmgr: bool = True


class DeployItem(Strict):
    from_: str = Field(alias="from")
    to: str


class Workload(Strict):
    start: str
    stop: Optional[str] = None
    env: dict[str, str] = {}
    warmup: Duration = 0
    duration: Duration = 5_000_000_000


class Config(Strict):
    version: Literal[1]
    target: Target = Target()
    build: list[str] = []  # host commands run from the project root before deploying (MCP: tiktik_build_deploy)
    deploy: list[DeployItem] = []
    workload: Optional[Workload] = None
    contracts: list[Contract]

    @model_validator(mode="after")
    def _unique_ids(self) -> "Config":
        ids = [c.id for c in self.contracts]
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        if dupes:
            raise ValueError(f"duplicate contract ids: {', '.join(dupes)}")
        return self


def load_config(path: str | Path) -> Config:
    with open(path, encoding="utf-8") as fh:
        raw = yaml.safe_load(fh)
    return Config.model_validate(raw)


def json_schema() -> dict:
    return Config.model_json_schema(by_alias=True)
