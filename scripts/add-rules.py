#!/usr/bin/env python3
"""Add the committee-meeting rules (wnvMeet/) to the shared Realtime Database rules document.

The page stores its data in the Firebase project of Hakoot (ge5072-live-quiz), which has ONE rules document,
kept in ../ge5072-live-quiz/database.rules.json and ../ge5072-class-wall/database.rules.json (identical).
This script replaces the wnvMeet part of the Hakoot copy, then runs the class wall's merge-rules.py, which keeps
every non-wall key (wnvMeet included) and writes the merged document to both repos. Publish it in the Firebase
console afterwards (Realtime Database > Rules), exactly as for Hakoot and Ladpet.

    python3 scripts/add-rules.py

Access model: there are no sign-ins. A meeting lives at wnvMeet/<code>, where <code> is 24 random letters and
digits that only the committee has (it is in the link they are sent, after the #). The parent wnvMeet/ cannot be
read, so codes cannot be listed. Anyone with the code can read the meeting and edit any member's answers.
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HAKOOT = os.path.join(os.path.dirname(HERE), 'ge5072-live-quiz')
WALL = os.path.join(os.path.dirname(HERE), 'ge5072-class-wall')

M = "root.child('wnvMeet').child($code)"


def text(maxlen, minlen=0):
    return {".validate": f"newData.isString() && newData.val().length >= {minlen} && newData.val().length <= {maxlen}"}


MONTH = "/^(jan|feb|mar|apr|may)$/"
WNV = {
    "wnvMeet": {
        "$code": {
            ".read": "$code.matches(/^[A-Za-z0-9]{24}$/)",
            "meta": {
                ".write": "$code.matches(/^[A-Za-z0-9]{24}$/)",
                ".validate": "newData.hasChildren(['title', 'members'])",
                "title": text(120, 1),
                "teamsUrl": {".validate": "newData.isString() && newData.val().beginsWith('https://teams.microsoft.com/') && newData.val().length <= 400"},
                "members": {
                    "$m": {
                        ".validate": "$m.matches(/^m[0-9]$/) && newData.hasChildren(['en', 'th'])",
                        "en": text(80, 1),
                        "th": text(80, 1),
                        "enShort": text(40, 1),
                        "thShort": text(40, 1),
                        "chair": {".validate": "newData.isBoolean()"},
                        "$other": {".validate": False},
                    },
                },
                "$other": {".validate": False},
            },
            "resp": {
                "$m": {
                    ".write": f"{M}.child('meta/members').child($m).exists()",
                    ".validate": "newData.hasChildren(['at'])",
                    "at": {".validate": "newData.val() == now"},
                    "first": {".validate": f"newData.isString() && newData.val().matches({MONTH})"},
                    "second": {".validate": f"newData.isString() && newData.val().matches({MONTH}) && newData.val() != newData.parent().child('first').val()"},
                    "days": {"$d": {".validate": "$d.matches(/^(mon|tue|wed|thu|fri)$/) && newData.val() == true"}},
                    "time": text(80),
                    "date": {".validate": "newData.isString() && newData.val().matches(/^2027-0[1-5]-[0-3][0-9]$/)"},
                    "format": {".validate": "newData.isString() && newData.val().matches(/^(onsite|online|either)$/)"},
                    "roles": {"$r": {".validate": "$r.matches(/^(news|slides|eval|pr|academic|media|portfolio)$/) && newData.val() == true"}},
                    "note": text(2000),
                    "$other": {".validate": False},
                },
            },
            "$other": {".validate": False},
        },
    },
}

src = os.path.join(HAKOOT, 'database.rules.json')
doc = json.load(open(src))
doc['rules'].update(WNV)
open(src, 'w').write(json.dumps(doc, indent=2, ensure_ascii=False) + '\n')
print('updated', src)
subprocess.run([sys.executable, os.path.join(WALL, 'scripts', 'merge-rules.py'), HAKOOT], check=True)
