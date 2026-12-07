---
title: Now
permalink: /now/
layout: default
description: What Chris de Sousa is working on right now.
---
{% assign now = site.data.now %}
<article class="prose">
<h1 class="page-title">Now</h1>
<p class="lede">{{ now.headline }}</p>
<p class="meta meta-line">Updated <time datetime="{{ now.updated | date_to_xmlschema }}">{{ now.updated | date: '%b %-d, %Y' }}</time></p>

{% for section in now.sections %}
<h2 class="now-head">{{ section.label | capitalize }}</h2>
<ul class="rows now-list">
  {% for item in section.items %}
  <li{% if item.quiet %} class="now-quiet"{% endif %}>{% if item.url %}<a href="{{ item.url | relative_url }}">{{ item.text }}</a>{% else %}{{ item.text }}{% endif %}{% for link in item.links %}{% if forloop.first %} {% elsif forloop.last %} or {% else %}, {% endif %}<a href="{{ link.url }}">{{ link.label }}</a>{% endfor %}{% if item.links %}.{% endif %}</li>
  {% endfor %}
</ul>
{% endfor %}

<p class="aside">This is a <a href="https://nownownow.com/about">now page</a>.</p>
</article>
