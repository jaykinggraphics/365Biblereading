.bible-selectors{
display:grid;
grid-template-columns:1.4fr 1fr .65fr;
gap:12px;
padding:14px 20px;
border-bottom:1px solid var(--border,#e8e1dc);
}

.bible-selectors label{
display:flex;
flex-direction:column;
gap:7px;
font-size:12px;
font-weight:600;
}

.bible-selectors select{
width:100%;
min-width:0;
padding:10px;
border:1px solid var(--border,#ddd);
border-radius:9px;
background:var(--card,#fff);
color:var(--text,#222);
font:inherit;
}

.reader-loading{
padding:45px 15px;
text-align:center;
opacity:.7;
}

.reader-copyright{
padding:12px 20px;
font-size:11px;
line-height:1.6;
opacity:.7;
border-top:1px solid var(--border,#e8e1dc);
}

.reader-navigation{
display:flex;
gap:8px;
}

.reader-navigation button:disabled{
opacity:.4;
cursor:not-allowed;
}

.reader-body p{
line-height:1.9;
margin-bottom:16px;
}

.reader-body sup{
font-size:.7em;
margin-right:4px;
}

@media(max-width:600px){
.bible-selectors{
grid-template-columns:1fr 1fr;
}
.bible-selectors label:first-child{
grid-column:1/-1;
}
.reader-footer{
flex-wrap:wrap;
gap:12px;
}
.reader-footer>span{
width:100%;
}
}
