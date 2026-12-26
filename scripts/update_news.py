#!/usr/bin/env python3
"""Fetch publisher RSS/Atom feeds and publish source-attributed news links; no AI or prediction generation."""
import json,re,html,urllib.request,urllib.parse,xml.etree.ElementTree as ET
from datetime import datetime,timezone
from email.utils import parsedate_to_datetime

FEEDS={\n "Rochester NY":[\n  "https://www.rochesterfirst.com/feed/",\n  "https://13wham.com/news/local.rss",\n  "https://www.whec.com/feed/",\n  "https://www.democratandchronicle.com/rss/"\n ]\n}
